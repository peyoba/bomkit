"""Excel 优先：保留旧公司分组、候选展开及主表，不设网页审批门禁。"""

from __future__ import annotations

import copy
import io
import json
import re
from collections import Counter, defaultdict
from dataclasses import asdict
from datetime import date
from importlib import resources

from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill

from .grouping import clean_secondary_category, group_and_sort
from .matching import build_material_rc_index, match_device
from .models import BomItem, MaterialItem, cell_text, is_dnp
from .lineage import (
    exclude_entries,
    join_previous,
    load_lineage,
    order_items,
    reference_tolerance_alternatives,
    search_reference,
    suggest_near,
)
from .parse_rc import normalize_tolerance
from .render import (
    FILL_DNP,
    FILL_MATCH,
    FILL_MISSING,
    FILL_MULTI_A,
    FILL_MULTI_B,
    FILL_MULTI_PARAM_A,
    FILL_MULTI_PARAM_B,
    FILL_NON_COMPONENT,
    FILL_NONE,
    FILL_PARAM,
    _col_letter_to_index,
    _index_to_col_letter,
    _resolve_row,
    render,
)
from .review_export import safe_cell
from .review_import import import_bom, normalize_header, validate_rows
from .review_rules import candidate_findings, material_evidence
from .schema import ProfileError
AMBER = PatternFill("solid", fgColor="FFEB9C", bgColor="FFEB9C")
STATUS_FILLS = {
    "exact": FILL_MATCH,
    "model": FILL_MATCH,
    "substring": AMBER,
    "param": FILL_PARAM,
    "none": FILL_NONE,
    "non_component": FILL_NON_COMPONENT,
    # 备选（同值但精度不一致）：不自动匹配，主表展开为备选行，状态列标琥珀色待确认
    "alternative": AMBER,
}
# DNP（不贴装）/非物料整行浅灰：用户确认保留的 v2 例外（其余行不做整行铺色）。
FILL_NON_POP = PatternFill("solid", fgColor="EDEDED", bgColor="EDEDED")
_REF_LEVEL_MAP = {"位号匹配": "exact", "型号精确匹配": "exact", "型号匹配": "model",
                  "料号匹配": "substring", "参数匹配": "param"}
# 主表匹配状态文案（与本地旧工具一致）：精确/型号/料号/参数/未匹配/非物料 + 备选（精度不一致待确认）；
# 上一版继承/参考表只影响 level，文案仍按命中级归类，继承来源写入 Excel校对提示。
_STD_STATUS = {
    "exact": "精确匹配", "model": "型号匹配", "substring": "料号匹配",
    "param": "参数匹配", "none": "未匹配", "non_component": "非物料", "skipped": "",
    "alternative": "备选",
}
# 状态列底色：料号匹配与精确/型号匹配同为浅绿（旧工具基线；琥珀色仅留作旧版渲染兼容）。
_V2_STATUS_FILLS = {
    "exact": FILL_MATCH,
    "model": FILL_MATCH,
    "substring": FILL_MATCH,
    "param": FILL_PARAM,
    "none": FILL_NONE,
    "non_component": FILL_NON_COMPONENT,
    "alternative": AMBER,
}
# 多候选/备选提示统一措辞：候选已在主表原地展开，不再有底部候选区。
_EXPAND_HINT = "候选已在主表原地展开（候选i/n），请保留正确候选、删除其余候选行"
_ALTERNATIVE_HINT = "同值物料精度与本行不一致，不自动匹配；已在主表展开为备选i/n，请确认精度是否可用"


_RELATION_LABELS = {"tighter": "更严", "looser": "更松", "unknown": "未标精度"}


def _alternative_text(alt: dict) -> str:
    tolerance = alt.get("tolerance") or "未标注"
    label = _RELATION_LABELS.get(alt.get("tolerance_relation", ""), "精度不同")
    return f"{alt['code']}[{alt['spec']}｜精度 {tolerance}（{label}）]"


def _attach_alternatives(match: dict, item: BomItem, ref_entries=None) -> dict:
    """未匹配但库里有同值、精度不一致的物料 → 转为备选候选行（不自动匹配，交人工确认）。

    备选来自两处：金蝶物料表参数匹配带出的 alternatives，以及参考表里同值不同精度的已批料。
    """
    if match.get("level") != "none":
        return match
    alternatives = list(match.get("alternatives") or [])
    if ref_entries:
        known = {a["code"] for a in alternatives}
        for alt in reference_tolerance_alternatives(item, ref_entries):
            if alt["code"] not in known:
                alternatives.append(alt)
                known.add(alt["code"])
    if not alternatives:
        return match
    match["level"] = "alternative"
    match["status_text"] = f"备选1/{len(alternatives)}"
    match["confidence"] = "low"
    match["candidates"] = [{"code": a["code"], "name": a["name"], "spec": a["spec"]} for a in alternatives]
    match["alternative_details"] = alternatives
    return match


def _standard_status(level: str) -> str:
    return _STD_STATUS.get(level, "")


def material_input(rows):
    """金蝶完整表，或旧格式的规格→编码/金蝶系统型号字典。"""
    if rows is None:
        return "none", [], {}
    validate_rows(rows)
    for index, row in enumerate(rows[:50]):
        headers = [normalize_header(h) for h in row]

        def column(*names, headers=headers):
            return next((c for c, h in enumerate(headers) if h in names), None)

        code_col = column("编码", "物料编码", "code")
        spec_col = column("规格型号", "spec")
        kind = "kingdee"
        if spec_col is None:
            spec_col = column("规格", "device")
            kind = "legacy"
        if code_col is None or spec_col is None:
            continue
        name_col = column("名称", "物料名称", "name")
        disabled_col = column("禁用状态", "disabled", "status")
        system_col = column("金蝶系统型号", "系统型号")
        materials, lookup = [], {}
        for raw in rows[index + 1 :]:

            def get(col, raw=raw):
                return cell_text(raw[col]) if col is not None and col < len(raw) else ""

            if get(disabled_col).lower() in ("是", "disabled", "true", "1", "yes"):
                continue
            spec, code = get(spec_col), get(code_col)
            if not spec:
                continue
            if kind == "legacy":
                lookup[spec] = {"code": code, "name": "", "spec": get(system_col)}
            else:
                materials.append(MaterialItem(code=code, name=get(name_col), spec=spec))
        return kind, materials, lookup
    raise ProfileError("INVALID_PROFILE", "物料表需包含编码/规格型号，或旧格式的物料编码/规格/金蝶系统型号")


def _empty_match(level):
    return {
        "level": level,
        "status_text": "" if level == "skipped" else "未匹配",
        "confidence": None,
        "candidates": [],
        "selected": 0,
        "manual_code": None,
    }


def _lineage_result(item, prev, ref_entries, kind, materials, rc_index, code_to_material, lookup):
    """谱系匹配：上一版位号联结 → 参考表 → 金蝶级联/旧简易表。返回 (match, note, source)。"""
    device = (item.mpn or item.value).strip()
    notes = []

    def by_material(exclude=""):
        """参考表优先，其次金蝶级联。返回 (match, note, source)。"""
        if ref_entries:
            entries = exclude_entries(ref_entries, exclude)
            hits, level_text = search_reference(item, entries)
            if hits:
                codes = {h.code for h in hits}
                level = _REF_LEVEL_MAP.get(level_text, "model")
                if len(codes) > 1:
                    level = "multi"
                cands = [h.as_candidate() for h in hits]
                srcs = "/".join(sorted({h.source for h in hits if h.source}))
                note = f"【参考表·{level_text}】编码取自 {srcs}"
                if level in ("model", "substring", "param"):
                    note += "，建议人工确认"
                if level == "multi":
                    note += "；" + _EXPAND_HINT
                return {
                    "level": level, "status_text": _standard_status(level),
                    "confidence": "high" if level_text in ("位号匹配", "型号精确匹配") else "medium",
                    "candidates": cands,
                }, note, "reference"
        if kind == "none":
            return _empty_match("none"), "未提供金蝶物料表，无法检索系统", ""
        if not device:
            return _empty_match("none"), "系统无匹配，需新建编码", ""
        if kind == "legacy":
            candidate = lookup.get(device.strip())
            result = _empty_match("none")
            if candidate and (candidate["code"] or candidate["spec"]):
                result.update(level="exact", status_text="精确匹配", confidence="high", candidates=[candidate])
                return result, "【精确匹配】旧简易物料表", ""
            return result, "系统无匹配，需新建编码", ""
        result = match_device(
            device, materials, rc_index, name=item.value, footprint=item.footprint, tolerance=item.tolerance,
        )
        tags = {"exact": "精确匹配", "model": "型号匹配", "substring": "料号匹配",
                "param": "参数匹配", "multi": "多候选"}
        if result["level"] in tags:
            note = f"【{tags[result['level']]}】编码取自金蝶物料表"
            if result["level"] in ("model", "substring", "param", "multi"):
                note += "，建议人工确认"
            if result["level"] == "multi":
                note += "；" + _EXPAND_HINT
            return result, note, ""
        if result["level"] == "none":
            note = "系统无匹配，需新建编码"
            suggestions = suggest_near(item, materials, rc_index)
            if suggestions:
                result["suggestions"] = suggestions
                note += "；备选：" + "；".join(f"{s['code']}[{s['spec']}]" for s in suggestions[:3])
            return result, note, ""
        return result, "", ""

    inherited, split = (join_previous(item, prev) if prev else (None, False))
    if inherited is not None and not split:
        if kind == "kingdee" and code_to_material:
            direct = code_to_material.get(inherited.code)
            if direct is not None:
                return {
                    "level": "exact", "status_text": _standard_status("exact"), "confidence": "high",
                    "candidates": [{"code": direct.code, "name": direct.name, "spec": direct.spec}],
                }, "【上一版继承】同位号同值，规格按金蝶刷新", "previous"
            dead = inherited.code
            result, note, source = by_material(exclude=dead)
            notes.append(f"原编码{dead}已从金蝶删除")
            if note:
                notes.append(note)
            return result, "；".join(notes), source
        # 没有金蝶表可核验：直接沿用上一版编码与规格
        return {
            "level": "exact", "status_text": _standard_status("exact"), "confidence": "medium",
            "candidates": [inherited.as_candidate()],
        }, "【上一版继承】未提供金蝶表，沿用上一版规格", "previous"
    if inherited is not None and split:
        cur = item.value if not item.tolerance or item.tolerance in item.value \
            else f"{item.value} {item.tolerance}".strip()
        notes.append(f"【位号拆分】上一版[{inherited.spec}]与本版[{cur}]不同，按本版值重新匹配")
        result, note, source = by_material()
        if note:
            notes.append(note)
        return result, "；".join(notes), source
    result, note, source = by_material()
    return result, note, source


def analyze_excel(bom_rows, material_rows=None, platform="auto", previous_rows=None,
                  reference_rows=None, sort_mode="legacy"):
    profile, source, skipped = import_bom(bom_rows, platform)
    kind, materials, lookup = material_input(material_rows)
    prev = load_lineage(previous_rows, source="上一版BOM")
    refs = []
    for i, rows in enumerate(reference_rows or []):
        lineage = load_lineage(rows, source=f"参考表{i + 1}")
        if lineage:
            refs.append(lineage)
    ref_entries = [e for lineage in refs for e in lineage.entries]
    company_v2 = sort_mode == "company" or prev is not None or bool(refs)
    raw_groups = defaultdict(list)
    inputs = []
    for row in source:
        f = row["fields"]
        item = BomItem(
            **{
                k: f[k]
                for k in (
                    "value",
                    "designator",
                    "qty",
                    "footprint",
                    "mpn",
                    "manufacturer",
                    "description",
                    "category",
                    "tolerance",
                )
            },
            dnp=is_dnp(f["description"]),
        )
        if profile["platform"] != "jlc" and not item.mpn.strip():
            item.mpn = item.value
        inputs.append(item)
        raw_groups[(item.value, item.footprint, item.dnp)].append(row)
    merged = group_and_sort(inputs)
    rc_index = build_material_rc_index(materials)
    code_to_material = {m.code: m for m in materials if m.code}
    items, stats, cache = [], Counter(), {}
    for row_id, item in enumerate(merged):
        fields = asdict(item)
        device = item.mpn
        key = (device, item.value, item.footprint, item.tolerance, item.designator)
        lineage_mode = prev is not None or bool(ref_entries) or sort_mode == "company"
        if not lineage_mode and key in cache:
            match, note, origin = copy.deepcopy(cache[key])
        elif not lineage_mode:
            # 无谱系输入：保持原有行为（旧工具逐字符搬运路径），仅补充备注文案
            if kind == "none":
                result = _empty_match("skipped")
                note, origin = "", ""
            elif not device:
                result = _empty_match("none")
                note, origin = "系统无匹配，需新建编码", ""
            elif kind == "legacy":
                candidate = lookup.get(device.strip())
                result = _empty_match("none")
                note, origin = "系统无匹配，需新建编码", ""
                if candidate and (candidate["code"] or candidate["spec"]):
                    result.update(level="exact", status_text="精确匹配", confidence="high", candidates=[candidate])
                    note = "【精确匹配】旧简易物料表"
            else:
                result = match_device(
                    device, materials, rc_index, name=item.value, footprint=item.footprint, tolerance=item.tolerance
                )
                tags = {"exact": "精确匹配", "model": "型号匹配", "substring": "料号匹配",
                        "param": "参数匹配", "multi": "多候选"}
                note, origin = "", ""
                if result["level"] in tags:
                    note = f"【{tags[result['level']]}】编码取自金蝶物料表"
                    if result["level"] in ("model", "substring", "param", "multi"):
                        note += "，建议人工确认"
                    if result["level"] == "multi":
                        note += "；" + _EXPAND_HINT
                elif result["level"] == "none":
                    note = "系统无匹配，需新建编码"
                    suggestions = suggest_near(item, materials, rc_index)
                    if suggestions:
                        result["suggestions"] = suggestions
                        note += "；备选：" + "；".join(f"{s['code']}[{s['spec']}]" for s in suggestions[:3])
            match = copy.deepcopy(result)
            match["source"] = origin
            match.setdefault("suggestions", [])
            cache[key] = (copy.deepcopy(match), note, origin)
        else:
            result, note, origin = _lineage_result(
                item, prev, ref_entries, kind, materials, rc_index, code_to_material, lookup)
            match = copy.deepcopy(result)
            match["source"] = origin
            match.setdefault("suggestions", [])
        match = _attach_alternatives(match, item, ref_entries)
        if match["level"] == "alternative":
            # 保留【位号拆分】等说明；"系统无匹配/备选：…" 之后的内容由备选行与精度提示替代
            kept_parts = []
            for part in note.split("；"):
                if "系统无匹配" in part or part.startswith("备选："):
                    break
                if part:
                    kept_parts.append(part)
            note = "；".join(part for part in ("；".join(kept_parts), _ALTERNATIVE_HINT) if part)
        match["selected"] = next((i for i, c in enumerate(match["candidates"]) if c["code"].startswith("01.")), 0)
        match["manual_code"] = None
        stats[match["level"]] += 1
        if match.get("source") == "previous":
            stats["previous"] += 1
        elif match.get("source") == "reference":
            stats["reference"] += 1
        if "DNP 不贴装" not in note and item.dnp:
            note = "【DNP 不贴装】" + ("；" + note if note else "")
        elif match["level"] == "non_component" and not note:
            note = "【非物料】测试点/孔位"
        # 旧工具按未清洗的 Secondary Category 判类别（"场效应管(MOSFET)" 命中 MOSFET=7），
        # 显示名仍用清洗后的文本，故两者都留一份供排序使用。
        fields["category_raw"] = fields["category"]
        fields["category"] = clean_secondary_category(fields["category"])
        fields["note"] = note
        fields["anomaly"] = False
        n_refs = len({t for t in re.split(r"[,，;；\s]+", fields["designator"]) if t})
        if n_refs and float(fields["qty"] or 0) != n_refs and match["level"] != "non_component":
            fields["anomaly"] = True
            fields["note"] = f"位号{n_refs}个与数量{int(fields['qty'])}不一致，请核对" + ("；" + note if note else "")
        # 原始 BOM 型号（嘉立创 Comment 原文优先，其次 Device/Name），供"核对后删"列使用
        fields["source_text"] = fields["description"] or fields["mpn"] or fields["value"]
        items.append(
            {
                "row_id": row_id,
                "fields": fields,
                "match": match,
                "_sources": raw_groups[(item.value, item.footprint, item.dnp)],
            }
        )
    if company_v2:
        items = order_items(items)
    return {
        "items": items,
        "profile": profile,
        "skipped": skipped,
        "material_kind": kind,
        "meta_inherit": {
            "pcba_name": prev.pcba_name if prev else "",
            "pcba_model": prev.pcba_model if prev else "",
        },
        "stats": {
            "source_rows": len(source),
            "groups": len(items),
            "quantity": sum(i.qty for i in inputs),
            "material_count": len(lookup) if kind == "legacy" else len(materials),
            "multi": stats["multi"],
            "unmatched": stats["none"],
            "alternative": stats["alternative"],
            "non_component": stats["non_component"],
            "low_confidence": stats["substring"],
            "previous": stats["previous"],
            "reference": stats["reference"],
        },
    }


# 公司规则 v2 主表布局（规范第 2 节）：公司基线列 A–L 顺序不变，「精度」列固定追加在最后
# （默认 M；include_raw_model=True 时在 J 插入"原始BOM型号（核对后删）"，
#  JLC规格/Description/匹配状态顺延为 K/L/M，精度为 N）。
_V2_STANDARD_HEADERS = ["序号", "物料编码", "物料名称", "规格型号（金蝶）", "位号", "数量",
                        "封装", "厂商", "备注"]
_V2_AUX_HEADERS = ["JLC规格", "Description", "匹配状态"]
_V2_RAW_MODEL_HEADER = "原始BOM型号（核对后删）"
_TOLERANCE_HEADER = "精度"
_TOLERANCE_WIDTH = 10
# A–I 为常规内容列；I（备注）数据行留空，由 _company_workbook_v2 清成真空单元格。
_V2_HEAD_COLUMNS = {
    "A": "seq", "B": "code", "C": "material_name", "D": "material_spec",
    "E": "designator", "F": "qty", "G": "footprint", "H": "manufacturer", "I": None,
}
_V2_HEAD_WIDTHS = {"A": 6, "B": 16, "C": 17, "D": 47, "E": 60, "F": 8, "G": 13, "H": 15, "I": 10}


def _field_col(columns: dict, field_id: str) -> int:
    """按字段名在 v2 布局里定位列号（「精度」列追加在最后，不能再写死"状态列=最后一列"）。"""
    letter = next(letter for letter, field in columns.items() if field == field_id)
    return _col_letter_to_index(letter)


_STANDARD_COLS = 9  # 组底色只铺 A–I；辅助列 J 起保持白底


def _v2_layout(include_raw_model: bool):
    """按是否附带"原始BOM型号"列生成 (columns, headers, widths)，禁止硬编码列数。

    「精度」列是提取到的阻容精度（±1% 等），固定追加在最后一列，不移动 A–L 基线列。
    """
    tail_fields = ["mpn", "description", "match_status"]
    tail_widths = [30, 15, 14]
    tail_headers = list(_V2_AUX_HEADERS)
    if include_raw_model:
        tail_fields.insert(0, "source_text")
        tail_widths.insert(0, 14)
        tail_headers.insert(0, _V2_RAW_MODEL_HEADER)
    tail_fields.append("tolerance")
    tail_widths.append(_TOLERANCE_WIDTH)
    tail_headers.append(_TOLERANCE_HEADER)
    columns, widths = dict(_V2_HEAD_COLUMNS), dict(_V2_HEAD_WIDTHS)
    headers = list(_V2_STANDARD_HEADERS)
    for offset, (field, header, width) in enumerate(zip(tail_fields, tail_headers, tail_widths)):
        letter = _index_to_col_letter(len(_V2_HEAD_COLUMNS) + offset + 1)
        columns[letter] = field
        widths[letter] = width
        headers.append(header)
    return columns, headers, widths


_BOM_LIST_WORD = "BOM清单"
_INVALID_FILENAME_CHARS = re.compile(r'[\\/:*?"<>|\r\n\t]+')


def _safe_filename_part(text) -> str:
    """文件名片段：去掉 Windows 不允许的字符与首尾空格/点。"""
    return _INVALID_FILENAME_CHARS.sub("_", str(text or "")).strip().strip(" .")


def default_output_filename(pcba_model: str = "", fallback: str = "", day: date | None = None) -> str:
    """默认保存/下载文件名：`<PCBA型号>-BOM清单-<当天日期YYYYMMDD>.xlsx`。

    PCBA 型号为空时退回 fallback（通常是输入文件名），都为空时用 `BOM清单-日期`。
    网页端 `web/src/lib/outputName.ts` 用同一规则，避免两边不一致。
    """
    stamp = (day or date.today()).strftime("%Y%m%d")
    prefix = _safe_filename_part(pcba_model) or _safe_filename_part(fallback)
    base = f"{prefix}-{_BOM_LIST_WORD}-{stamp}" if prefix else f"{_BOM_LIST_WORD}-{stamp}"
    return f"{base}.xlsx"



_EMPTY_BOARD_SUFFIX = re.compile(r"[（(]\s*空\s*[)）]\s*$")


def _bare_board_name(name) -> str:
    """PCB 空板行名称：本地基线写成 "<名称>(空)"（半角括号）；已带 (空) 时只统一括号，不重复拼接。"""
    text = cell_text(name).strip()
    if not text:
        return ""
    return _EMPTY_BOARD_SUFFIX.sub("", text).strip() + "(空)"


def _company_workbook(items, meta, has_material):
    for item in items:
        fields = item["fields"]
        # Excel单元格上限不是业务行数上限。只在必要时去除位号分隔空格，避免静默截断。
        if len(fields["designator"]) > 32767:
            fields["designator"] = fields["designator"].replace(", ", ",")
        if any(isinstance(v, str) and len(v) > 32767 for v in fields.values()):
            raise ProfileError("INVALID_ROWS", "合并后字段超过Excel单元格32767字符限制，请拆分输入后重试")
    profile = json.loads(resources.files("bomcore").joinpath("presets/default_output_template.json").read_text())
    if not has_material:
        profile["columns"].pop("L")
    # 「精度」列固定追加在最后一列（A–L 公司基线列序不变）：有物料表为 M，无物料表为 L
    last_letter = max(profile["columns"], key=_col_letter_to_index)
    tolerance_letter = _index_to_col_letter(_col_letter_to_index(last_letter) + 1)
    profile["columns"][tolerance_letter] = "tolerance"
    profile["headers"] = (
        ["序号", "物料编码", "物料名称", "规格型号（金蝶）", "位号", "数量", "封装", "厂商", "备注",
         "JLC规格", "Description"]
        + (["匹配状态"] if has_material else [])
        + [_TOLERANCE_HEADER]
    )
    widths = {"A": 6, "B": 16, "C": 17, "D": 47, "E": 60, "F": 8, "G": 13, "H": 15, "I": 10, "J": 30, "K": 15}
    if has_material:
        widths["L"] = 14
    widths[tolerance_letter] = _TOLERANCE_WIDTH
    profile["column_widths"] = widths
    workbook = load_workbook(io.BytesIO(render(items, profile, meta)))
    ws = workbook.active
    row_number, multi_group, quantity = 5, 0, 0
    for item in items:
        fields = item["fields"]
        resolved = _resolve_row(item)
        group_fill = None
        if resolved["expand"]:
            a, b = (
                (FILL_MULTI_PARAM_A, FILL_MULTI_PARAM_B)
                if item["match"]["status_text"].startswith("参数匹配")
                else (FILL_MULTI_A, FILL_MULTI_B)
            )
            group_fill = a if multi_group % 2 == 0 else b
            multi_group += 1
        for result in resolved["rows"]:
            # 旧公司备注列是未填写单元格，不写空字符串占位。
            ws.cell(row_number, 9).value = None
            ws.cell(row_number, 9).data_type = "n"
            # 按候选组交替，A-I铺色；单匹配仅状态列着色，恢复旧辅助列及DNP颜色。
            for cell in ws[row_number]:
                cell.fill = PatternFill()
            if group_fill:
                for col in range(1, 10):
                    ws.cell(row_number, col).fill = group_fill
            if has_material:
                fill = group_fill or STATUS_FILLS.get(result["level"])
                if fill:
                    ws.cell(row_number, 12).fill = fill
            if has_material and fields["mpn"] and result["level"] not in ("non_component", "skipped"):
                if not result.get("code"):
                    ws.cell(row_number, 2).fill = FILL_MISSING
                if not result.get("spec"):
                    ws.cell(row_number, 4).fill = FILL_MISSING
            if is_dnp(fields["description"]):
                ws.cell(row_number, 11).fill = FILL_DNP
            quantity += fields["qty"]
            row_number += 1
    return workbook, row_number - 5, quantity


def _company_workbook_v2(items, meta, has_material, include_raw_model=False):
    """公司规则 v2：主表原地展开候选、按级别/候选组着色，日志留给 Excel校对提示。

    默认 12 列对齐本地旧工具 A–L；include_raw_model=True 追加"原始BOM型号（核对后删）"核对列。
    备注列数据行留空，处理过程（继承/位号拆分/候选/备选/警告）全部写入 Excel校对提示。
    """
    for item in items:
        fields = item["fields"]
        if len(fields["designator"]) > 32767:
            fields["designator"] = fields["designator"].replace(", ", ",")
        if any(isinstance(v, str) and len(v) > 32767 for v in fields.values()):
            raise ProfileError("INVALID_ROWS", "合并后字段超过Excel单元格32767字符限制，请拆分输入后重试")
        match = item["match"]
        # 候选不再收进底部候选区：清 manual_code 让 render 原地展开（共享序号 + 候选i/n）。
        match["manual_code"] = None
        # 先记下候选来源（参数匹配候选走双蓝交替，其余走双橙），再统一成 7 类标准状态文案。
        match["param_group"] = "参数匹配" in cell_text(match.get("status_text"))
        level = match.get("level")
        if level == "multi":
            match["status_text"] = "候选1/1"
        elif level == "alternative":
            match["status_text"] = f"备选1/{max(len(match.get('candidates') or []), 1)}"
        else:
            match["status_text"] = _standard_status(level)
    columns, headers, widths = _v2_layout(include_raw_model)
    profile = json.loads(resources.files("bomcore").joinpath("presets/default_output_template.json").read_text())
    profile["columns"] = columns
    profile["headers"] = headers
    profile["column_widths"] = widths
    # 着色全部由本函数按规范第 5 节处理，关掉 render 的旧级别配色避免覆盖。
    profile["style"] = {**profile.get("style", {}), "status_colors": False,
                        "missing_highlight": False, "dnp_highlight": False}
    meta = {**meta, "pcb_name": _bare_board_name(meta.get("pcb_name"))}
    workbook = load_workbook(io.BytesIO(render(items, profile, meta)))
    ws = workbook.active
    total_cols = len(columns)
    status_col, desc_col = _field_col(columns, "match_status"), _field_col(columns, "description")
    row_number, quantity, group_index = 5, 0, 0
    for item in items:
        fields, match = item["fields"], item["match"]
        resolved = _resolve_row(item)
        group_fill = None
        if resolved["expand"]:
            if match.get("param_group"):
                group_fill = FILL_MULTI_PARAM_A if group_index % 2 == 0 else FILL_MULTI_PARAM_B
            else:
                group_fill = FILL_MULTI_A if group_index % 2 == 0 else FILL_MULTI_B
            group_index += 1
        dnp_row = bool(fields.get("dnp"))
        non_component = match["level"] == "non_component"
        for result in resolved["rows"]:
            # 备注列是未填写单元格，不写空字符串占位。
            ws.cell(row_number, 9).value = None
            ws.cell(row_number, 9).data_type = "n"
            for cell in ws[row_number]:
                cell.fill = PatternFill()
            if dnp_row or non_component:
                # DNP/非物料保留整行浅灰；DNP 的 Description 再标暗红，非物料的状态列标浅灰。
                for col in range(1, total_cols + 1):
                    ws.cell(row_number, col).fill = FILL_NON_POP
                if dnp_row:
                    ws.cell(row_number, desc_col).fill = FILL_DNP
                if non_component:
                    ws.cell(row_number, status_col).fill = FILL_NON_COMPONENT
            else:
                if group_fill is not None:
                    # 候选组交替色只铺常规内容列与状态列，辅助列保持白底。
                    for col in range(1, _STANDARD_COLS + 1):
                        ws.cell(row_number, col).fill = group_fill
                    ws.cell(row_number, status_col).fill = group_fill
                else:
                    status_fill = _V2_STATUS_FILLS.get(result["level"])
                    if status_fill is not None:
                        ws.cell(row_number, status_col).fill = status_fill
            # 缺码/缺规格的黄色提示优先于底色：DNP 行即使整行灰底也仍标出待补编码。
            if has_material and (fields.get("mpn") or fields.get("value")) \
                    and result["level"] not in ("non_component", "skipped"):
                if not result.get("code"):
                    ws.cell(row_number, 2).fill = FILL_MISSING
                if not result.get("spec"):
                    ws.cell(row_number, 4).fill = FILL_MISSING
            quantity += fields["qty"]
            row_number += 1
    return workbook, row_number - 5, quantity


_CONFLICTS = {
    "value_mismatch",
    "package_mismatch",
    "property_mismatch",
    "manufacturer_mismatch",
    "source_value_conflict",
    "source_property_conflict",
    "source_package_conflict",
    "library_package_conflict",
}


def _tolerance_notes(fields: dict, match: dict) -> list[str]:
    """阻容精度核对提示（只在需要人工确认时给出，精度一致的行不刷提示页）。

    - 备选（精度不一致）：列出库里同值但精度不同/未标精度的编码，说明未自动匹配、需人工确认；
    - 未匹配且无同值料：提示库内无同值可用命中。
    """
    shown = cell_text(fields.get("tolerance"))
    if match.get("level") == "alternative":
        details = match.get("alternative_details") or []
        listed = "；".join(_alternative_text(a) for a in details)
        return [f"阻容精度不一致（未自动匹配）：BOM {shown or '未标注'}；备选精度：{listed}"]
    if not normalize_tolerance(fields.get("tolerance")):
        return []
    if match.get("level") in ("non_component", "skipped", "exact", "model", "substring"):
        return []  # 型号/料号命中时精度随料号确定，不再单独核对
    if match.get("candidates"):
        # 参数匹配/多候选现在只可能是同精度（compare_tolerance == 'same'）
        return []
    return [f"阻容精度：BOM {shown}，库内无同值可用命中，请核对备选或新建编码"]


def _trace(workbook, analysis, bom_rows):
    raw = workbook.create_sheet("原始输入")
    for nr, row in enumerate(bom_rows, 1):
        for nc, value in enumerate(row, 1):
            safe_cell(raw, nr, nc, value)
    raw.freeze_panes = f"A{analysis['profile']['header_row_index'] + 2}"
    notes = workbook.create_sheet("Excel校对提示")
    for c, title in enumerate(("主表序号", "位号", "请在Excel中处理（不阻断导出）"), 1):
        safe_cell(notes, 1, c, title).font = Font(bold=True)
    notes.column_dimensions["A"].width = 14
    notes.column_dimensions["B"].width = 35
    notes.column_dimensions["C"].width = 100
    nr = 2
    for item in analysis["items"]:
        match, fields = item["match"], item["fields"]
        messages = []
        # 主表备注列留空：匹配方式、上一版继承、位号拆分、备选型号等过程日志全部落到本页。
        note = cell_text(fields.get("note"))
        if note:
            messages.append(note)
        if match["level"] == "multi":
            messages.append("同组候选已展开；请在Excel保留正确候选、删除其余候选，不能直接将展示数量合计用于采购")
        elif match["level"] == "substring":
            messages.append("低置信度料号匹配，请在Excel核对完整规格")
        elif match["level"] == "param":
            messages.append("参数匹配，请在Excel核对电压、介质、厂商等完整要求")
        elif match["level"] == "none":
            messages.append("未匹配，请在Excel补充或核实物料编码/规格")
        sources = item["_sources"]
        for key, label in (("mpn", "型号"), ("manufacturer", "厂商"), ("tolerance", "精度")):
            values = {r["fields"][key].strip() for r in sources if r["fields"][key].strip()}
            if len(values) > 1:
                messages.append(
                    f"组内{label}不同；主表仍按旧规则合并并取首个非空值，原始输入附表保留全部原值，请在Excel核对是否需拆分"
                )
        messages.extend(_tolerance_notes(fields, match))
        if match["level"] != "non_component":
            for source in sources:
                messages.extend(source["issues"])
            if match["candidates"]:
                chosen = match["candidates"][match["selected"]]
                material = {**chosen, "footprint": "", "tolerance": "", "manufacturer": ""}
                evidence = material_evidence(material)
                for source in sources:
                    findings, _ = candidate_findings(
                        source, material, evidence, analysis["profile"]["platform"] == "jlc"
                    )
                    messages.extend(
                        f"{f['reason']}；原值：{f['original']}；库值：{f['library']}"
                        for f in findings
                        if f["code"] in _CONFLICTS
                    )
        if messages:
            text = "；".join(dict.fromkeys(messages))
            if len(text) > 32000:
                text = text[:32000] + "…提示过长，请结合完整原始输入核对"
            for c, value in enumerate((item["row_id"] + 2, fields["designator"], text), 1):
                safe_cell(notes, nr, c, value)
            nr += 1
    if nr == 2:
        safe_cell(notes, nr, 3, "没有额外提示。此文件为转换结果，不代表物料已经工程审批。")
    notes.freeze_panes = "C2"


def convert_excel(args: dict) -> dict:
    """无确认会话的一键转换；Excel编辑是用户明确选择的主工作流。"""
    if not isinstance(args, dict):
        raise ProfileError("INVALID_ROWS", "转换参数必须为对象")
    meta = args.get("meta") or {}
    if not isinstance(meta, dict) or any(not isinstance(v, str) or len(v) > 32767 for v in meta.values()):
        raise ProfileError("INVALID_ROWS", "表头信息必须为有效文本")
    include_trace = args.get("include_trace", False)
    if not isinstance(include_trace, bool):
        raise ProfileError("INVALID_ROWS", "附表选项必须为布尔值")
    # 主表核对列：默认 12 列对齐本地模板；勾选后追加"原始BOM型号（核对后删）"成为 13 列。
    include_raw_model = args.get("include_raw_model", False)
    if not isinstance(include_raw_model, bool):
        raise ProfileError("INVALID_ROWS", "「原始BOM型号」列选项必须为布尔值")
    previous_rows = args.get("previous_rows")
    reference_rows = args.get("reference_rows") or []
    if previous_rows is not None and not isinstance(previous_rows, list):
        raise ProfileError("INVALID_ROWS", "上一版 BOM 必须为行数组")
    if not isinstance(reference_rows, list):
        raise ProfileError("INVALID_ROWS", "物料参考表必须为行数组列表")
    sort_mode = args.get("sort_mode", "auto")
    if sort_mode not in ("auto", "legacy", "company"):
        raise ProfileError("INVALID_ROWS", "sort_mode 只能是 auto、legacy 或 company")
    if sort_mode == "auto":
        # 给了谱系输入就走公司规则 v2，否则保持旧工具行为（契约 v1.1 A.5）
        sort_mode = "company" if (previous_rows is not None or reference_rows) else "legacy"
    for label, rows in [("上一版 BOM", previous_rows)] + [(f"参考表{i + 1}", r) for i, r in enumerate(reference_rows)]:
        if rows is not None and load_lineage(rows) is None:
            raise ProfileError(
                "INVALID_PROFILE",
                f"{label}不是成品 PCBA BOM：需含 物料编码 / 规格型号 / 位号 表头（请确认选对文件或工作表）",
            )
    analysis = analyze_excel(args.get("bom_rows"), args.get("material_rows"), args.get("platform", "auto"),
                             previous_rows=previous_rows, reference_rows=reference_rows, sort_mode=sort_mode)
    # PCBA 名称/型号未给出时从上一版表头继承（改版时请核对版本号）
    inherit = analysis.get("meta_inherit") or {}
    for key in ("pcba_name", "pcba_model"):
        if not meta.get(key) and inherit.get(key):
            meta = {**meta, key: inherit[key]}
    company_v2 = sort_mode == "company"
    if company_v2:
        workbook, count, quantity = _company_workbook_v2(
            analysis["items"], meta, args.get("material_rows") is not None, include_raw_model)
    else:
        workbook, count, quantity = _company_workbook(
            analysis["items"], meta, args.get("material_rows") is not None)
    if include_trace:
        _trace(workbook, analysis, args["bom_rows"])
    output = io.BytesIO()
    workbook.save(output)
    workbook.close()
    return {
        "data": output.getvalue(),
        "stats": {**analysis["stats"], "output_rows": count, "display_quantity": quantity},
        "format": analysis["profile"]["name"],
        "material_format": {"none": "未提供", "kingdee": "金蝶完整物料表", "legacy": "旧简易物料表"}[
            analysis["material_kind"]
        ],
        # 生效后的表头信息（含从上一版 BOM 继承的 PCBA 名称/型号），供默认文件名使用
        "meta": meta,
    }
