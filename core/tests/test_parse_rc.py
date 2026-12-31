# -*- coding: utf-8 -*-
"""迁移自旧仓库 tests/test_value_parsing.py，import 路径改为 bomcore.parse_rc。
逻辑与断言语义保持不变（见旧文件 docstring 里记录的两个真实事故复盘）。
"""
from bomcore.parse_rc import (
    compare_tolerance,
    parse_bom_rc_value,
    parse_bom_tolerance,
    parse_material_rc_params,
    resolve_bom_tolerance,
)


class TestParseMaterialRcParams:
    def test_kilo_ohm_with_omega_suffix(self):
        r = parse_material_rc_params("47kΩ±1%/R0603(RS-03K4702FT)/FH(风华)", "贴片电阻")
        assert r is not None
        assert r["value"] == 47000.0
        assert r["package"] == "0603"
        assert r["tolerance"] == "1%"

    def test_zero_ohm_with_omega_suffix(self):
        r = parse_material_rc_params("0Ω ±1% /R0603 (RS-03000FT)/FH(风华)", "贴片电阻")
        assert r is not None
        assert r["value"] == 0.0

    def test_mega_ohm_with_omega_suffix(self):
        r = parse_material_rc_params("1MΩ±1%/R0603(RS-03K1004FT)/FH(风华)", "贴片电阻")
        assert r is not None
        assert r["value"] == 1_000_000.0

    def test_milliohm_vs_megaohm_are_not_conflated(self):
        milli = parse_material_rc_params("10m/0603", "电阻")
        mega = parse_material_rc_params("10M/0603", "电阻")
        assert milli["value"] == 0.01
        assert mega["value"] == 10_000_000.0
        assert milli["value"] != mega["value"]

    def test_compound_milliohm_suffix(self):
        r = parse_material_rc_params("HoYH1206-1W-90mR-1%/1206/Milliohm(毫欧)", "电流采样电阻")
        assert r is not None
        assert r["value"] == 0.09

    def test_does_not_misread_digits_inside_part_number(self):
        r = parse_material_rc_params("10kΩ±1%/R0603(RS-03K1002FT)/FH(风华)", "贴片电阻")
        assert r["value"] == 10000.0

    def test_compact_decimal_notation_on_isolated_segment(self):
        r = parse_material_rc_params("4R7", "贴片电阻")
        assert r["value"] == 4.7

    def test_letter_prefixed_multiplier_without_unit_word(self):
        r = parse_material_rc_params("RL1812A470K/R1812", "压敏电阻")
        assert r["value"] == 470_000.0

    def test_opaque_part_number_is_not_misparsed(self):
        assert parse_material_rc_params("RS-03K1002FT", "贴片电阻") is None
        assert parse_material_rc_params("TD03G1002BT", "贴片电阻") is None

    def test_capacitor_uppercase_unit(self):
        r = parse_material_rc_params("100NF/50V", "贴片电容")
        assert r["value"] == 100_000.0

    def test_capacitor_micro_sign_and_greek_mu(self):
        r1 = parse_material_rc_params("1µF", "贴片电容")  # U+00B5 micro sign
        r2 = parse_material_rc_params("1μF", "贴片电容")  # U+03BC Greek mu
        assert r1["value"] == 1_000_000.0
        assert r2["value"] == 1_000_000.0

    def test_non_rc_component_returns_none(self):
        assert parse_material_rc_params("STM32F103RCT6/ST/LQFP64", "单片机") is None

    def test_placeholder_spec_returns_none(self):
        assert parse_material_rc_params("NC", "贴片电阻") is None


class TestParseBomRcValue:
    def test_resistor_with_omega(self):
        assert parse_bom_rc_value("47kΩ") == ("R", 47000.0)
        assert parse_bom_rc_value("0Ω") == ("R", 0.0)
        assert parse_bom_rc_value("1MΩ") == ("R", 1_000_000.0)

    def test_milliohm(self):
        assert parse_bom_rc_value("90mΩ") == ("R", 0.09)

    def test_dnp_suffix_is_stripped(self):
        assert parse_bom_rc_value("10kΩ-DNP") == ("R", 10000.0)

    def test_capacitor_units_case_insensitive(self):
        assert parse_bom_rc_value("4.7UF") == ("C", 4_700_000.0)
        assert parse_bom_rc_value("100NF") == ("C", 100_000.0)
        assert parse_bom_rc_value("100nF") == ("C", 100_000.0)

    def test_capacitor_micro_sign_and_greek_mu(self):
        assert parse_bom_rc_value("1µF") == ("C", 1_000_000.0)
        assert parse_bom_rc_value("1μF") == ("C", 1_000_000.0)

    def test_conservative_about_free_text_part_numbers(self):
        assert parse_bom_rc_value("TMP101NA/3K-DNP") == (None, None)
        assert parse_bom_rc_value("3K") == (None, None)


class TestBomRcToleranceExtraction:
    """阻容精度提取：EDA 导出的 BOM 常把精度写在值里（'10kΩ±1%'、'100nF/50V/±10%'）。"""

    def test_tolerance_in_value_is_extracted(self):
        assert parse_bom_tolerance("10kΩ±1%") == "±1%"
        assert parse_bom_tolerance("10kΩ 1%", "R0603") == "±1%"
        assert parse_bom_tolerance("100nF/50V/±10%") == "±10%"

    def test_value_without_tolerance_stays_empty(self):
        assert parse_bom_tolerance("100nF/50V/X7R") == ""
        assert parse_bom_tolerance("10kΩ") == ""

    def test_non_rc_text_is_never_read_as_tolerance(self):
        assert parse_bom_tolerance("STM32F103RCT6") == ""
        assert parse_bom_tolerance("湿度传感器 0-100%RH") == ""

    def test_value_with_tolerance_or_voltage_still_parses(self):
        # 带精度/耐压段的真实写法以前整串匹配不上 → 阻容行整行漏匹配，精度也无从核对
        assert parse_bom_rc_value("10kΩ±1%") == ("R", 10000.0)
        assert parse_bom_rc_value("100nF/50V/±10%") == ("C", 100000.0)
        assert parse_bom_rc_value("0.1μF/16V") == ("C", 100000.0)
        assert parse_bom_rc_value("10pF/50V") == ("C", 10.0)
        assert parse_bom_rc_value("10K 1%", "R0603") == ("R", 10000.0)

    def test_explicit_column_wins_and_description_is_fallback(self):
        assert resolve_bom_tolerance("±5%", "10kΩ±1%") == "±5%"
        assert resolve_bom_tolerance("", "10kΩ±1%") == "±1%"
        assert resolve_bom_tolerance("", "10kΩ", "R0603", "RES 10K 1% 0402") == "±1%"
        assert resolve_bom_tolerance("", "10kΩ", "R0603", "") == ""


class TestMaterialToleranceCodes:
    """公司/嘉立创规格编码的尾字母精度：RC-0402-470K-F、CC-0201-100nF-10V-K。"""

    def test_letter_code_is_read_as_percent(self):
        assert parse_material_rc_params("RC-0402-470K-F", "贴片电阻")["tolerance"] == "1%"
        assert parse_material_rc_params("CC-0201-100nF-10V-K", "贴片电容")["tolerance"] == "10%"
        assert parse_material_rc_params("CC-0603-22μF-10V-M", "贴片电容")["tolerance"] == "20%"

    def test_capacitor_absolute_pf_codes_are_not_percent(self):
        # 电容 B/C/D 是 ±0.1/0.25/0.5pF 绝对公差，不能当百分数
        assert parse_material_rc_params("CC-0402-10pF-50V-C", "贴片电容")["tolerance"] is None

    def test_part_numbers_are_not_misread(self):
        assert parse_material_rc_params("RS-03K1002FT", "贴片电阻") is None
        assert parse_material_rc_params("0603B104K500NT", "贴片电容") is None

    def test_compare_tolerance_relation(self):
        assert compare_tolerance("±1%", "1%") == "same"
        assert compare_tolerance("±5%", "1%") == "tighter"
        assert compare_tolerance("±1%", "5%") == "looser"
        assert compare_tolerance("±1%", None) == "unknown"
        assert compare_tolerance("", "1%") == ""
