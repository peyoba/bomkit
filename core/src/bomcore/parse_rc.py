"""R/C 值、封装、精度解析。

本模块的正则与常量表逐字符原样从旧核心
(jlc_bom_converter_core.py 行 51-70, 261-458) 搬运，只做接口适配（去掉
self/cls 依赖，改为独立函数）。见 docs/05-migration-map.md 边界 case 清单
第 2-9 条 —— 这些注释里记录的坑都是真实生产事故复盘，禁止"优化"掉。
"""
from __future__ import annotations

import re

# ── 封装表 ──

# Imperial (EIA) package codes and their metric (IEC) equivalents refer to the
# exact same physical footprint (e.g. imperial '0603' == metric '1608'), but a
# BOM and a material spec don't always use the same convention. Without this
# mapping, package-based candidate filtering in param_fallback_search would
# treat them as different packages and could discard the correct candidate.
PACKAGE_METRIC_TO_IMPERIAL = {
    "1005": "0402",
    "1608": "0603",
    "2012": "0805",
    "3216": "1206",
    "3225": "1210",
    "4516": "1806",
    "4532": "1812",
    "5025": "2010",
    "6332": "2512",
}

_IMPERIAL_PACKAGES = frozenset({
    "0201", "0402", "0603", "0805", "1206", "1210", "1806", "1812",
    "2010", "2512", "6032",
})

# 识别门必须同时含公制码，否则上面那张映射表基本是死代码：extract_package
# 早先只用英制集合过滤，9 个公制键里只有 '3216' 碰巧也在英制集合中，其余 8 个
# 永远走不到 normalize_package。表现为公制表头的 BOM（R1608 / C2012 / C3225）
# 解析出 package=None，param_fallback_search 的封装过滤整段被跳过，0402 的件
# 可能被当成 0603 的唯一命中返回，且状态仍标"参数匹配"。
# 注：封装过滤是软过滤（无命中则保留全部候选），故扩大识别集合只会让过滤更准，
# 不会把今天能匹上的候选筛掉。
KNOWN_PACKAGES = _IMPERIAL_PACKAGES | frozenset(PACKAGE_METRIC_TO_IMPERIAL)


def normalize_package(package: str | None) -> str | None:
    """Map a metric (IEC) package code to its imperial (EIA) equivalent so
    that package comparisons treat '3216' and '1206' as the same size."""
    if package is None:
        return None
    return PACKAGE_METRIC_TO_IMPERIAL.get(package, package)


def extract_package(footprint: str | None) -> str | None:
    """Extract package size from footprint (e.g. 'R0603' -> '0603')."""
    if not footprint:
        return None
    m = re.match(r"^[A-Za-z]*(\d{4})", footprint.strip())
    return m.group(1) if m and m.group(1) in KNOWN_PACKAGES else None


# ── R/C parameter parsing ──
#
# Both the BOM side (parse_bom_rc_value) and the material-table side
# (parse_material_rc_params) share the same underlying value-extraction
# helpers (parse_resistor_ohms / parse_capacitor_pf) so the two can never
# disagree on what a given unit string means. This replaced two independent,
# subtly inconsistent regex implementations that:
#   - required different capitalisation for capacitor units (UF vs uF),
#   - only recognised the Greek mu (U+03BC) and not the micro sign (U+00B5)
#     that JLC EDA / Kingdee exports actually use,
#   - used `\b` as a word boundary after the resistor multiplier letter, which
#     silently fails right before 'Ω' because Python's regex engine treats the
#     Greek letter Ω as a word character — so specs like '47kΩ' never matched,
#   - collapsed milli- and mega-ohm into the *same* multiplier for material
#     specs ('10m' parsed as 10 mega-ohm, not 10 milli-ohm), which could match
#     a 10mΩ current-sense resistor in the BOM to a completely wrong 10MΩ part.

OHM_WORD = r"(?:Ω|欧|[Oo][Hh][Mm])"
_RC_SPLIT_RE = re.compile(r"[\/()（）,，]")
R_MULT = {"m": 1e-3, "R": 1, "r": 1, "K": 1e3, "k": 1e3, "M": 1e6}
C_UNIT_MULT = {"p": 1, "P": 1, "n": 1e3, "N": 1e3, "u": 1e6, "U": 1e6, "μ": 1e6, "µ": 1e6}

# ── 阻容精度（tolerance）──
# 真实数据里精度有两种写法，必须都能认出来，否则参数匹配会把 ±1% 的 BOM 行配成 ±5% 的料：
#   1. 百分数：'10kΩ±1%'、'4.7K±1%/R0603'、'100PF/100V 10%/0603'、'0603 200PF 200V 5%'
#   2. EIA/IEC 字母码（公司/嘉立创规格编码）：'RC-0402-470K-F'、'CC-0201-100nF-10V-K'
#      F=±1% G=±2% J=±5% K=±10% M=±20%（电阻另有 A/B/C/D=±0.05/0.1/0.25/0.5%）。
#      电容的 B/C/D 是绝对 pF 公差（±0.1/0.25/0.5pF），与百分数不可比，故电容只认 F/G/J/K/M。
_TOL_PCT_RE = re.compile(r"±?\s*(\d+(?:\.\d+)?)\s*%")
_TOL_CODE_R = {
    "A": "0.05%", "B": "0.1%", "C": "0.25%", "D": "0.5%",
    "F": "1%", "G": "2%", "J": "5%", "K": "10%", "M": "20%",
}
_TOL_CODE_C = {"F": "1%", "G": "2%", "J": "5%", "K": "10%", "M": "20%"}
# 超过 50% 的百分数不是阻容精度（'0-100%RH' 这类描述不能当公差）。
_MAX_TOLERANCE_PERCENT = 50.0


def _pct_tolerance(text: str) -> str | None:
    """文本里的百分数精度，归一化为 '1%'；没有或数值不像公差时返回 None。"""
    for m in _TOL_PCT_RE.finditer(str(text or "")):
        if float(m.group(1)) <= _MAX_TOLERANCE_PERCENT:
            return m.group(1) + "%"
    return None


def _code_tolerance(text: str, comp_type: str | None) -> str | None:
    """公司规格编码的尾字母精度（'RC-0402-470K-F' -> '1%'）。

    只在用 '-' 分段的编码里、且最后一段恰好是一个字母时才认，避免把
    'RS-03K1002FT'、'0603B104K500NT' 这类料号里的字母当精度。
    """
    head = str(text or "").split("/")[0].strip()
    parts = [p.strip() for p in head.split("-") if p.strip()]
    if len(parts) < 2:
        return None
    tail = parts[-1].upper()
    if len(tail) != 1:
        return None
    table = _TOL_CODE_C if comp_type == "C" else _TOL_CODE_R
    return table.get(tail)


def rc_segments(text: str) -> list[str]:
    """Split a spec/name string on common delimiters so that a value embedded
    in one segment (e.g. the leading '10kΩ' in '10kΩ±1%/R0603(RS-03K1002FT)')
    isn't confused with digits inside an unrelated part-number segment."""
    parts = [p.strip() for p in _RC_SPLIT_RE.split(text) if p.strip()]
    return parts or [text.strip()]


def parse_resistor_ohms(seg: str, allow_compact: bool = False) -> float | None:
    """Try to extract a resistance value (in ohms) from a single text segment.

    Returns a float or None. `allow_compact` enables the decimal-replacement
    notation (e.g. '4R7' == 4.7Ω, '10K1' == 10.1kΩ), which is only safe to try
    on short, mostly-numeric segments — enabling it globally would misread
    digits embedded in opaque part numbers as resistor values.
    """
    # Milliohm compound suffix: '90mR', '90mΩ', '90m欧'. Note the multiplier
    # letter here is deliberately lowercase-only and NOT matched case-insensitively:
    # 'm' means milli and 'M' means mega, and conflating them silently mismatches
    # current-sense resistors (10mΩ) against 10MΩ parts.
    m = re.search(r"(?<![0-9.])(\d+(?:\.\d+)?)\s*m\s*(?:[Rr]\b|" + OHM_WORD + r")", seg)
    if m:
        return float(m.group(1)) * 1e-3

    # Explicit ohm/欧/ohm unit word, with an optional K/M multiplier before it.
    m = re.search(r"(?<![0-9.])(\d+(?:\.\d+)?)\s*([KM])?\s*" + OHM_WORD, seg)
    if m:
        num = float(m.group(1))
        mult_char = m.group(2)
        mult = R_MULT[mult_char] if mult_char else 1
        return num * mult

    # Bare number + multiplier letter, no unit word (e.g. '4.7K', '100R').
    # Block a preceding digit/dot (so we don't split a larger number in half)
    # but allow a preceding letter, and require the letter not be immediately
    # followed by another alphanumeric (so 'RS-03K1002FT' is correctly rejected
    # while 'RL1812A470K' is correctly accepted).
    m = re.search(r"(?<![0-9.])(\d+(?:\.\d+)?)\s*([RKMrkm])(?![0-9a-zA-Z])", seg)
    if m:
        return float(m.group(1)) * R_MULT[m.group(2)]

    if allow_compact:
        m = re.fullmatch(r"(\d+)([RKMrkm])(\d+)", seg)
        if m:
            whole, mult_char, frac = m.groups()
            return float(f"{whole}.{frac}") * R_MULT[mult_char]

    return None


def parse_capacitor_pf(seg: str) -> float | None:
    """Try to extract a capacitance value (in pF) from a single text segment.
    Accepts both the Greek mu (μ, U+03BC) and the micro sign (µ, U+00B5), and
    both upper- and lower-case unit letters (uF/UF, nF/NF, pF/PF).
    """
    m = re.search(r"(?<![0-9.])(\d+(?:\.\d+)?)\s*([pnuUNPμµ])\s*[Ff](?![a-zA-Z])", seg)
    if m:
        num = float(m.group(1))
        mult = C_UNIT_MULT.get(m.group(2)) or C_UNIT_MULT[m.group(2).lower()]
        return num * mult
    return None


_VALUE_SPLIT_RE = re.compile(r"[/,，;；()（）\s]+")


def _value_segments(text: str) -> list[str]:
    """把 BOM 值拆成候选段（'0.1μF/16V' -> ['0.1μF', '16V']）。"""
    return [seg for seg in _VALUE_SPLIT_RE.split(text) if seg]


def _strip_tolerance_token(seg: str) -> str:
    return _TOL_PCT_RE.sub("", seg).strip()


def _parse_value_segment(seg: str, footprint: str | None) -> tuple[str | None, float | None]:
    # Resistor: <number>[m|k|K|M]?[欧|Ω|ohm] — the whole segment must be the value.
    m = re.match(r"^(\d+(?:\.\d+)?)\s*([mkKM])?\s*" + OHM_WORD + r"$", seg)
    if m:
        num = float(m.group(1))
        mult_char = m.group(2) or ""
        multiplier = {"m": 1e-3, "k": 1e3, "K": 1e3, "M": 1e6, "": 1}[mult_char]
        return "R", num * multiplier

    # Capacitor: <number>[u|U|n|N|p|P|μ|µ]F — the whole segment must be the value.
    m = re.match(r"^(\d+(?:\.\d+)?)\s*([pnuUNPμµ])\s*[Ff]$", seg)
    if m:
        num = float(m.group(1))
        mult = C_UNIT_MULT.get(m.group(2)) or C_UNIT_MULT[m.group(2).lower()]
        return "C", num * mult

    # 裸数值（嘉立创/立创EDA 常导出 '499'、'1k'，没有单位）：只有封装明确以 R 开头
    # 才按电阻解析，避免把 '100' 这类无单位数字误判成电容值。
    if footprint and re.match(r"^R\s*\d{4}", footprint.strip(), re.IGNORECASE):
        m = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([kKmMrR]?)", seg)
        if m:
            return "R", float(m.group(1)) * R_MULT.get(m.group(2) or "", 1)

    return None, None


def parse_bom_rc_value(name: str, footprint: str | None = None) -> tuple[str | None, float | None]:
    """Parse R/C value from BOM Name field (e.g. '10kΩ' -> ('R', 10000) / '100nF' -> ('C', 100000)).

    Intentionally conservative: the BOM 'Name' field can also hold arbitrary
    part numbers for non-R/C components (e.g. 'TMP101NA/3K-DNP'), so — unlike
    the material-table parser — this only trusts a segment that is *entirely*
    consumed by a single value expression, never a value found inside a
    larger free-text string. Real exports write '10kΩ±1%'、'0.1μF/16V'、
    '100nF/50V/±10%'：精度/耐压等附属段先切掉再匹配，否则整串匹配不上，
    阻容行会整行漏匹配（精度也就无从核对）。

    Returns (component_type, value_in_base_unit) or (None, None).
    """
    cleaned = re.sub(r"-?DNP$", "", str(name or "").strip(), flags=re.IGNORECASE).strip()
    if not cleaned:
        return None, None

    for seg in _value_segments(cleaned):
        comp_type, value = _parse_value_segment(_strip_tolerance_token(seg), footprint)
        if comp_type is not None:
            return comp_type, value
    return None, None


def parse_material_rc_params(spec: str, mat_name: str) -> dict | None:
    """Parse R/C parameters from material spec string.

    Unlike the BOM-side parser, this scans across delimiter-separated segments
    of a full spec string (e.g. '10kΩ±1%/R0603(RS-03K1002FT)/FH(风华)') looking
    for the first segment that contains a recognisable value, since the useful
    value is usually the first component of the spec and opaque part-number
    segments later in the string must not be mistaken for it.

    Returns dict {type, value, package, tolerance} or None.
    """
    if not spec or str(spec).strip() in ("", "nan", "NC"):
        return None

    comp_type = None
    if "电阻" in mat_name:
        comp_type = "R"
    elif "电容" in mat_name:
        comp_type = "C"
    if not comp_type:
        return None

    spec_str = str(spec).strip()

    value = None
    package = None

    # 精度：先认百分数（'10K±1%/R0603'、'0603 200PF 200V 5%'），再认编码尾字母
    # （'RC-0402-470K-F' -> 1%）。两者都没有时保持 None（精度未知，匹配时不算冲突）。
    tolerance = _pct_tolerance(spec_str) or _code_tolerance(spec_str, comp_type)

    # Package: find 4-digit known package code
    for pm in re.finditer(r"(\d{4})", spec_str):
        if pm.group(1) in KNOWN_PACKAGES:
            package = pm.group(1)
            break

    segments = rc_segments(spec_str)
    if comp_type == "R":
        for seg in segments:
            value = parse_resistor_ohms(seg, allow_compact=True)
            if value is not None:
                break
    elif comp_type == "C":
        for seg in segments:
            value = parse_capacitor_pf(seg)
            if value is not None:
                break

    if value is None:
        return None

    return {"type": comp_type, "value": value, "package": package, "tolerance": tolerance}


def normalize_tolerance(tol_str: str | None) -> str | None:
    """Normalize tolerance string: '±10%' / '10%' / '±1%' -> '10%' / '1%'."""
    if not tol_str:
        return None
    m = re.search(r"(\d+(?:\.\d+)?)\s*%", str(tol_str))
    return m.group(1) + "%" if m else None


def _tolerance_percent(tol_str) -> float | None:
    normalized = normalize_tolerance(tol_str)
    if not normalized:
        return None
    try:
        return float(normalized.rstrip("%"))
    except ValueError:
        return None


def compare_tolerance(bom_tolerance, lib_tolerance) -> str:
    """阻容精度核对：返回 'same' 一致 / 'tighter' 库比 BOM 更严 / 'looser' 库比 BOM 更松
    / 'unknown' 库未标精度 / '' BOM 没写精度（无需核对）。

    更严的料（±1% 顶 ±5%）满足要求，可以保留待人工确认；更松的料（±5% 顶 ±1%）
    不满足要求，必须排除——这正是"参数匹配把 ±1% 的行配成 ±5% 的料"的事故来源。
    """
    want = _tolerance_percent(bom_tolerance)
    if want is None:
        return ""
    have = _tolerance_percent(lib_tolerance)
    if have is None:
        return "unknown"
    if have == want:
        return "same"
    return "tighter" if have < want else "looser"


def parse_bom_tolerance(name: str, footprint: str | None = None, comp_type: str | None = None) -> str:
    """从 BOM 值/说明文本里提取阻容精度，返回 '±1%'；不是阻容或没写精度时返回 ''。

    只有文本本身能被识别为阻容值时才提取，避免把 '湿度传感器 0-100%RH' 这类
    描述里的百分数误当精度。
    """
    text = str(name or "").strip()
    if not text:
        return ""
    if comp_type is None:
        comp_type, _ = parse_bom_rc_value(text, footprint)
    if comp_type is None:
        return ""
    tol = _pct_tolerance(text) or _code_tolerance(text, comp_type)
    return f"±{tol}" if tol else ""


def resolve_bom_tolerance(tolerance: str, value: str = "", footprint: str | None = None,
                          description: str = "") -> str:
    """BOM 行精度：显式精度列优先；没给精度列时从 Name/Description 里提取。

    EDA 导出的 BOM 往往没有精度列，精度写在值里（'10kΩ±1%'、'0.1μF/16V ±10%'）
    或说明里（'RES 10K 1% 0402'）。不提取的话参数匹配会跳过精度核对。
    """
    given = str(tolerance or "").strip()
    if given:
        return given
    for text in (value, description):
        tol = parse_bom_tolerance(text, footprint)
        if tol:
            return tol
    return ""


def rc_values_equal(a: float, b: float) -> bool:
    if a == 0 and b == 0:
        return True
    if a == 0 or b == 0:
        return False
    return abs(a - b) / max(abs(a), abs(b)) < 0.01
