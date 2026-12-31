# -*- coding: utf-8 -*-
"""迁移自旧仓库 tests/test_matching_confidence.py。

原测试通过写临时 xlsx 文件 + JLCBOMConverter 构造入参；新测试直接构造
MaterialItem 列表 + match_config，调用 bomcore.matching.match_device，
断言语义保持不变（子串匹配护栏、参数匹配兜底）。
"""
from bomcore.matching import DEFAULT_MATCH_CONFIG, build_material_rc_index, match_device
from bomcore.models import MaterialItem


def _materials(rows):
    """rows: list of (code, name, spec) tuples -> list[MaterialItem]（enabled）。"""
    return [MaterialItem(code=c, name=n, spec=s, status="enabled") for c, n, s in rows]


class TestSubstringMatchGuards:
    def test_short_device_token_is_rejected(self):
        # 单字符 device token（如 'K'）若不设最短长度护栏，会子串命中海量无关规格。
        materials = _materials([("01.0001", "贴片电阻", "4.7K 1%/0603")])
        result = match_device("K", materials, build_material_rc_index(materials))
        assert result["level"] == "none"

    def test_token_glued_to_other_alphanumerics_is_rejected(self):
        materials = _materials([("01.0001", "贴片电阻", "10kΩ(RS-03K1002FT)")])
        result = match_device("K1002", materials, build_material_rc_index(materials))
        assert result["level"] == "none"

    def test_long_isolated_device_token_matches_with_low_confidence(self):
        materials = _materials([("01.0001", "贴片电阻", "10kΩ±1%/R0603(RS-03K1002FT)")])
        result = match_device("RS-03K1002FT", materials, build_material_rc_index(materials))
        assert result["level"] == "substring"
        assert result["code"] == "01.0001"

    def test_exact_match_is_still_high_confidence(self):
        materials = _materials([("01.0001", "贴片电阻", "STM32F103RCT6")])
        result = match_device("STM32F103RCT6", materials, build_material_rc_index(materials))
        assert result["level"] == "exact"
        assert result["status_text"] == "精确匹配"


class TestParameterFallbackRescuesRealCase:
    def test_10k_resistor_rescued_by_parameter_match(self):
        materials = _materials([("01.0001", "贴片电阻", "10K±1%/R0603")])
        result = match_device(
            "TD03G1002BT", materials, build_material_rc_index(materials),
            name="10kΩ", footprint="R0603", tolerance="±1%",
        )
        assert result["level"] == "param"
        assert result["code"] == "01.0001"


class TestNonComponent:
    def test_hole_and_test_point_flagged_non_component(self):
        materials = _materials([("01.0001", "贴片电阻", "10K")])
        rc_index = build_material_rc_index(materials)
        for device in ("Mounting_Hole", "Test-Point", "fiducial"):
            result = match_device(device, materials, rc_index, match_config=DEFAULT_MATCH_CONFIG)
            assert result["level"] == "non_component"


class TestToleranceVerification:
    """匹配时核对精度：精度必须一致才自动匹配；不一致的同值料只作备选（带精度关系）。"""

    def test_looser_library_tolerance_is_not_matched(self):
        materials = _materials([("01.0001", "贴片电阻", "10kΩ±5%/R0603")])
        result = match_device(
            "TD03G1002BT", materials, build_material_rc_index(materials),
            name="10kΩ±1%", footprint="R0603", tolerance="±1%",
        )
        assert result["level"] == "none"
        assert [a["code"] for a in result["alternatives"]] == ["01.0001"]
        assert result["alternatives"][0]["tolerance_relation"] == "looser"

    def test_same_tolerance_wins_and_no_alternative_needed(self):
        materials = _materials([
            ("01.0001", "贴片电阻", "10kΩ±5%/R0603"),
            ("01.0002", "贴片电阻", "10kΩ±1%/R0603"),
            ("01.0003", "贴片电阻", "10kΩ±0.1%/R0603"),
        ])
        result = match_device(
            "TD03G1002BT", materials, build_material_rc_index(materials),
            name="10kΩ±1%", footprint="R0603", tolerance="±1%",
        )
        assert result["level"] == "param"
        assert result["code"] == "01.0002"
        assert result["alternatives"] == []

    def test_tighter_library_tolerance_is_only_an_alternative(self):
        materials = _materials([("01.0001", "贴片电阻", "10kΩ±1%/R0603")])
        result = match_device(
            "TD03G1002BT", materials, build_material_rc_index(materials),
            name="10kΩ±5%", footprint="R0603", tolerance="±5%",
        )
        assert result["level"] == "none"
        assert result["alternatives"] == [
            {"code": "01.0001", "name": "贴片电阻", "spec": "10kΩ±1%/R0603",
             "tolerance": "1%", "tolerance_relation": "tighter"}
        ]

    def test_unknown_library_tolerance_is_only_an_alternative(self):
        materials = _materials([("01.0001", "贴片电阻", "10kΩ/R0603")])
        result = match_device(
            "TD03G1002BT", materials, build_material_rc_index(materials),
            name="10kΩ±1%", footprint="R0603", tolerance="±1%",
        )
        assert result["level"] == "none"
        assert result["alternatives"][0]["tolerance_relation"] == "unknown"

    def test_letter_code_material_spec_is_verified_too(self):
        materials = _materials([("01.0001", "贴片电阻", "RC-0402-10K-J")])
        result = match_device(
            "0402WGF1002TCE", materials, build_material_rc_index(materials),
            name="10kΩ±1%", footprint="R0402", tolerance="±1%",
        )
        # 库是 J=±5%，比 BOM 的 ±1% 松 → 不自动匹配，只作备选
        assert result["level"] == "none"
        assert result["alternatives"][0]["tolerance_relation"] == "looser"

    def test_without_bom_tolerance_no_alternatives_are_split_out(self):
        materials = _materials([("01.0001", "贴片电阻", "10kΩ±5%/R0603")])
        result = match_device(
            "TD03G1002BT", materials, build_material_rc_index(materials),
            name="10kΩ", footprint="R0603",
        )
        assert result["level"] == "param"
        assert result["code"] == "01.0001"
