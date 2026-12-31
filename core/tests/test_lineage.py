"""谱系匹配（上一版 / 参考表）与公司规则 v2 输出的回归测试。

覆盖 docs/02-contracts.md 附录 A 的验收点：
- 上一版位号联结继承编码、死编码改配、位号拆分改值、金蝶死码不写回
- 参考表按型号/阻容参数命中（不看位号）
- 排序：按旧工具 COMPONENT_ORDER 分类顺序、同类别按 Name、DNP/非物料最后
- 输出：默认 12 列对齐本地基线，原始BOM型号列由 include_raw_model 控制；备注列留空、
  日志进 Excel校对提示；候选原地展开；状态列分级着色
- 输入校验：不是成品 PCBA BOM 时给出可读错误
"""

import io
import re

import pytest
from openpyxl import load_workbook

from bomcore.excel_api import analyze_excel, convert_excel
from bomcore.lineage import load_lineage
from bomcore.schema import ProfileError

BOM_HEADER = ["Name", "Designator", "Quantity", "Footprint", "Device", "Manufacturer",
              "Comment", "Secondary Category", "Tolerance"]

MATERIAL = [
    ["编码", "名称", "规格型号"],
    ["01.01.001.01832", "贴片电阻", "10kΩ±1%/R0603(RS-03K1002FT)"],
    ["01.01.001.00873", "贴片电阻", "1K±1%/R0603(RS-03K1001FT)"],
    ["01.01.001.02359", "贴片电阻", "499Ω±1%/R0603"],
    ["01.01.001.01946", "贴片电容", "100nF±10%/50V/C0603（0603B104K500NT)"],
    ["01.01.001.01822", "贴片电容", "1uF±10%/50V/C0603(0603B105K500NT)"],
    ["01.01.001.02396", "贴片电容", "2.2nF±5%/50V/C0603(0603CG222J500NT)"],
    ["01.01.001.02368", "逻辑芯片", "SN74LVC1G3157DBVR/SOT-23-6"],
]

PREVIOUS = [
    ["PCBA BOM表"],
    ["物料编码", "", "PCBA名称", "OLD-BOARD", "", "PCBA型号", "OLD-V1.0"],
    ["序号", "物料编码", "物料名称", "规格型号（金蝶）", "位号", "数量", "封装", "厂商", "备注"],
    ["1", "", "OLD-BOARD（空）", "OLD-V1.0", "", "", "", "", "PCB"],
    ["2", "01.01.001.02368", "逻辑芯片", "SN74LVC1G3157DBVR/SOT-23-6", "U1", "1", "SOT-23-6", "TI", ""],
    ["3", "01.01.001.01832", "贴片电阻", "10kΩ±1%/R0603(RS-03K1002FT)", "R1", "1", "R0603", "国产", ""],
    ["4", "99.99.999.99999", "贴片电阻", "1K±1%/R0603(RS-03K1001FT)", "R2", "1", "R0603", "FLAG", ""],
    ["5", "01.01.001.01946", "贴片电容", "100nF±10%/50V/C0603（0603B104K500NT)", "C3", "1", "C0603", "国产", ""],
]

# 新版：R1 同位号同值(继承)、R2 旧码已删(改配)、C3 同位号改值(位号拆分)、
# U1 同位号同型号(继承)、R9 裸值 499(参数匹配)、R7 DNP(排最后)、Q9 全新料(需新建)
NEW_BOM = [
    BOM_HEADER,
    ["10kΩ", "R1", "1", "R0603", "10kΩ", "国产", "10kΩ", "贴片电阻", "±1%"],
    ["1k", "R2", "1", "R0603", "1k", "FLAG", "1k", "贴片电阻", "±1%"],
    ["10pF", "C3", "1", "C0603", "10pF", "国产", "10pF", "贴片电容", "±5%"],
    ["SN74LVC1G3157DBVR", "U1", "1", "SOT-23-6", "SN74LVC1G3157DBVR", "TI", "SN74LVC1G3157DBVR", "逻辑芯片", ""],
    ["499", "R9", "1", "R0603", "499", "国产", "499", "贴片电阻", "±1%"],
    ["100nF", "R7", "1", "C0603", "100nF-DNP", "国产", "100nF-DNP", "贴片电容", "±10%"],
    ["XYZ-NOT-EXIST-1", "Q9", "1", "SOT-23", "XYZ-NOT-EXIST-1", "未知", "XYZ-NOT-EXIST-1", "场效应管", ""],
]


def _by_designator(analysis):
    return {item["fields"]["designator"]: item for item in analysis["items"]}


def test_load_lineage_reads_rows_categories_and_title():
    lineage = load_lineage(PREVIOUS, source="上一版")
    assert lineage is not None
    assert lineage.pcba_name == "OLD-BOARD"
    assert lineage.pcba_model == "OLD-V1.0"
    assert [e.code for e in lineage.entries] == [
        "01.01.001.02368", "01.01.001.01832", "99.99.999.99999", "01.01.001.01946",
    ]
    # PCB 空板行（无编码）与备注被跳过；类别顺序 = 物料名称首次出现顺序
    assert lineage.category_order == ["逻辑芯片", "贴片电阻", "贴片电容"]
    assert lineage.entries[0].designators == {"U1"}


def test_load_lineage_rejects_non_pcba_sheet():
    assert load_lineage(BOM_HEADER and [BOM_HEADER, ["10kΩ", "R1", "1", "R0603"]]) is None


def test_previous_inherits_code_and_dead_code_is_replaced():
    analysis = analyze_excel(NEW_BOM, MATERIAL, previous_rows=PREVIOUS)
    items = _by_designator(analysis)
    assert items["R1"]["match"]["level"] == "exact"
    assert items["R1"]["match"]["candidates"][0]["code"] == "01.01.001.01832"
    assert "上一版继承" in items["R1"]["fields"]["note"]
    # 死编码：上一版 99.99.999.99999 不在金蝶表 → 按本版 1k 重新参数匹配
    assert items["R2"]["match"]["candidates"][0]["code"] == "01.01.001.00873"
    assert "已从金蝶删除" in items["R2"]["fields"]["note"]
    # 同位号改值：C3 从 100nF 改 10pF，旧码不沿用
    assert items["C3"]["match"]["level"] == "none"
    assert "位号拆分" in items["C3"]["fields"]["note"]


def test_bare_value_resistor_matches_by_ohm_spec():
    """499Ω 写在金蝶规格里（Ω 写法）也曾漏匹配，必须能参数命中。"""
    analysis = analyze_excel([["Name", "Designator", "Quantity", "Footprint"], ["499", "R9", "1", "R0603"]],
                             MATERIAL, sort_mode="company")
    assert analysis["items"][0]["match"]["candidates"][0]["code"] == "01.01.001.02359"


def test_reference_matches_by_model_and_param_without_designator():
    reference = [row for row in PREVIOUS if row[0] != "序号"]
    reference[2] = ["序号", "物料编码", "物料名称", "规格型号（金蝶）", "位号", "数量", "封装", "厂商", "备注"]
    reference[3] = ["1", "01.01.001.02396", "贴片电容", "2.2nF±5%/50V/C0603(0603CG222J500NT)", "C90", "1", "C0603", "", ""]
    rows = [BOM_HEADER, ["2.2nF", "C7", "1", "C0603", "2.2nF", "", "2.2nF", "贴片电容", "±5%"]]
    analysis = analyze_excel(rows, MATERIAL, reference_rows=[reference])
    match = analysis["items"][0]["match"]
    assert match["candidates"][0]["code"] == "01.01.001.02396"
    assert match["source"] == "reference"
    assert "参考表" in analysis["items"][0]["fields"]["note"]


def test_company_sort_order_values_and_dnp_last():
    analysis = analyze_excel(NEW_BOM, MATERIAL, previous_rows=PREVIOUS)
    # 排序沿用旧工具 COMPONENT_ORDER：电阻(1) → 电容(2) → 芯片/未识别(11)，同类别按 Name 文本升序，
    # DNP/非贴装项整段排到最后（不再按上一版类别顺序或阻容数值排序）。
    assert [i["fields"]["category"] for i in analysis["items"]] == [
        "贴片电阻", "贴片电阻", "贴片电阻", "贴片电容", "逻辑芯片", "场效应管", "贴片电容",
    ]
    assert [i["fields"]["designator"] for i in analysis["items"]] == [
        "R1", "R2", "R9", "C3", "U1", "Q9", "R7",
    ]
    assert analysis["items"][-1]["fields"]["dnp"] is True
    assert [item["row_id"] for item in analysis["items"]] == list(range(len(analysis["items"])))


def test_v2_workbook_default_12_columns_clean_note_and_trace_sheet():
    result = convert_excel({
        "bom_rows": NEW_BOM, "material_rows": MATERIAL, "previous_rows": PREVIOUS,
        "include_trace": True,
    })
    wb = load_workbook(io.BytesIO(result["data"]))
    ws = wb.active
    assert wb.sheetnames == ["PCBA BOM表", "原始输入", "Excel校对提示"]
    assert [ws.cell(3, col).value for col in range(1, 14)] == [
        "序号", "物料编码", "物料名称", "规格型号（金蝶）", "位号", "数量", "封装", "厂商",
        "备注", "JLC规格", "Description", "匹配状态", "精度"]
    assert ws.max_column == 13
    # 列宽/合并/行高对齐本地旧工具基线；「精度」列追加在 M，A–L 基线列不动
    assert {k: v.width for k, v in ws.column_dimensions.items()} == {
        "A": 6, "B": 16, "C": 17, "D": 47, "E": 60, "F": 8, "G": 13, "H": 15,
        "I": 10, "J": 30, "K": 15, "L": 14, "M": 10}
    assert sorted(str(m) for m in ws.merged_cells.ranges) == ["A1:M1", "D2:E2", "G2:M2"]
    assert ws.row_dimensions[1].height == 25 and ws.row_dimensions[2].height == 20
    assert all(ws.row_dimensions[row].height == 15 for row in range(5, ws.max_row + 1))
    # PCBA 名称/型号从上一版表头继承
    assert ws["D2"].value == "OLD-BOARD"
    assert ws["G2"].value == "OLD-V1.0"
    # 备注列数据行一律留空，过程日志全部迁到 Excel校对提示
    assert all(ws.cell(row, 9).value is None for row in range(5, ws.max_row + 1))
    notes = wb["Excel校对提示"]
    texts = [str(notes.cell(row, 3).value or "") for row in range(2, notes.max_row + 1)]
    assert any("上一版继承" in text for text in texts)
    assert any("位号拆分" in text for text in texts)
    # 提示页的主表序号按最终序号回填
    seqs = {ws.cell(row, 1).value for row in range(5, ws.max_row + 1)}
    assert {notes.cell(row, 1).value for row in range(2, notes.max_row + 1)} <= seqs
    # 状态文案只允许标准集合（多候选写 候选i/n，精度不一致备选写 备选i/n）
    allowed = {"精确匹配", "料号匹配", "型号匹配", "参数匹配", "未匹配", "非物料"}
    statuses = [ws.cell(row, 12).value for row in range(5, ws.max_row + 1)]
    assert all(
        s in allowed or re.fullmatch(r"(候选|备选)\d+/\d+", str(s)) for s in statuses
    )
    # 「精度」列写的是 BOM 提取到的精度（该样例每行都有精度列值）
    assert [ws.cell(row, 13).value for row in range(5, ws.max_row + 1)]
    assert "未匹配" in statuses
    assert result["stats"]["output_rows"] == len(NEW_BOM) - 1


def test_v2_matched_row_only_paints_status_and_unmatched_paints_b_and_d():
    ws = load_workbook(io.BytesIO(convert_excel({
        "bom_rows": NEW_BOM, "material_rows": MATERIAL, "previous_rows": PREVIOUS,
    })["data"])).active
    rows = {ws.cell(row, 5).value: row for row in range(5, ws.max_row + 1)}
    exact_row = rows["R1"]
    # 精确/继承行：正文无底色，仅状态列浅绿
    assert all(ws.cell(exact_row, col).fill.patternType is None for col in range(1, 12))
    assert ws.cell(exact_row, 12).fill.fgColor.rgb == "00C6EFCE"
    # 参数匹配：状态列浅蓝
    assert ws.cell(rows["R9"], 12).fill.fgColor.rgb == "00BDD7EE"
    # 未匹配：规格列留空，B/D 标黄，状态列浅红
    unmatched = rows["C3"]
    assert ws.cell(unmatched, 4).value is None
    assert ws.cell(unmatched, 2).fill.fgColor.rgb == "00FFFF00"
    assert ws.cell(unmatched, 4).fill.fgColor.rgb == "00FFFF00"
    assert ws.cell(unmatched, 12).fill.fgColor.rgb == "00FFC7CE"
    # DNP：整行浅灰 + Description 暗红，状态列仍为整行灰
    dnp_row = rows["R7"]
    assert ws.cell(dnp_row, 10).fill.fgColor.rgb == "00EDEDED"
    assert ws.cell(dnp_row, 11).fill.fgColor.rgb == "00E6B8AF"
    assert ws.cell(dnp_row, 12).fill.fgColor.rgb == "00EDEDED"


def test_dnp_row_keeps_grey_but_still_marks_missing_code():
    """DNP 行整行浅灰时，缺码仍要在编码/规格格标黄，避免漏补编码。"""
    rows = [["Name", "Designator", "Quantity", "Footprint", "Comment"],
            ["XYZ-NOT-EXIST-2", "Q5", "1", "SOT-23", "XYZ-NOT-EXIST-2-DNP"]]
    material = [["编码", "名称", "规格型号"], ["01.01.001.01832", "贴片电阻", "10kΩ±1%/R0603(A)"]]
    ws = load_workbook(io.BytesIO(convert_excel({
        "bom_rows": rows, "material_rows": material, "sort_mode": "company"})["data"])).active
    assert ws["A5"].fill.fgColor.rgb == "00EDEDED"   # 整行浅灰
    assert ws["K5"].fill.fgColor.rgb == "00E6B8AF"   # Description 暗红
    assert ws["B5"].fill.fgColor.rgb == "00FFFF00"   # 缺码黄底
    assert ws["D5"].fill.fgColor.rgb == "00FFFF00"   # 缺规格黄底
    assert ws["L5"].fill.fgColor.rgb == "00EDEDED" and ws["L5"].value == "未匹配"
    assert ws["D5"].value is None


def test_v2_raw_model_column_is_opt_in():
    base = {"bom_rows": NEW_BOM, "material_rows": MATERIAL, "previous_rows": PREVIOUS}
    ws12 = load_workbook(io.BytesIO(convert_excel(base)["data"])).active
    ws13 = load_workbook(io.BytesIO(convert_excel({**base, "include_raw_model": True})["data"])).active
    assert ws12.max_column == 13 and ws13.max_column == 14
    assert ws13.cell(3, 10).value == "原始BOM型号（核对后删）"
    assert [ws13.cell(3, col).value for col in range(11, 15)] == ["JLC规格", "Description", "匹配状态", "精度"]
    # 列宽：J=14, K=30, L=15, M=14, N=10（精度列）
    assert {k: v.width for k, v in ws13.column_dimensions.items()} == {
        "A": 6, "B": 16, "C": 17, "D": 47, "E": 60, "F": 8, "G": 13, "H": 15,
        "I": 10, "J": 14, "K": 30, "L": 15, "M": 14, "N": 10}
    assert sorted(str(m) for m in ws13.merged_cells.ranges) == ["A1:N1", "D2:E2", "G2:N2"]
    assert ws13.cell(3, 10).fill.fgColor.rgb == "00DAEEF3"  # 辅助列表头蓝底
    sources = [ws13.cell(row, 10).value or "" for row in range(5, ws13.max_row + 1)]
    assert "100nF-DNP" in sources  # 原始 BOM 原文（含 -DNP）
    assert all(ws13.cell(row, 13).value for row in range(5, ws13.max_row + 1))


def test_cli_with_raw_model_switch_controls_raw_model_column(tmp_path):
    """CLI：默认 13 列（含精度）；--with-raw-model 才追加"原始BOM型号（核对后删）"成为 14 列。"""
    from openpyxl import Workbook
    from bomkit_cli.main import main

    def write(path, rows):
        book = Workbook()
        for row in rows:
            book.active.append(row)
        book.save(path)

    bom, material, old = (tmp_path / n for n in ("bom.xlsx", "mat.xlsx", "old.xlsx"))
    write(bom, NEW_BOM)
    write(material, MATERIAL)
    write(old, PREVIOUS)
    out12, out13 = tmp_path / "out12.xlsx", tmp_path / "out13.xlsx"
    assert main([str(bom), "-m", str(material), "--old", str(old), "-o", str(out12)]) == 0
    assert main([str(bom), "-m", str(material), "--old", str(old),
                 "--with-raw-model", "-o", str(out13)]) == 0
    ws12 = load_workbook(out12).active
    ws13 = load_workbook(out13).active
    assert ws12.max_column == 13 and ws13.max_column == 14
    assert ws13.cell(3, 10).value == "原始BOM型号（核对后删）"
    assert [ws13.cell(3, col).value for col in range(11, 15)] == ["JLC规格", "Description", "匹配状态", "精度"]
    assert all(ws12.cell(row, 9).value is None for row in range(5, ws12.max_row + 1))
    assert all(ws13.cell(row, 9).value is None for row in range(5, ws13.max_row + 1))


def test_include_raw_model_must_be_boolean():
    with pytest.raises(ProfileError) as exc:
        convert_excel({"bom_rows": NEW_BOM, "material_rows": MATERIAL,
                       "previous_rows": PREVIOUS, "include_raw_model": "yes"})
    assert "原始BOM型号" in exc.value.message


def test_bare_board_row_name_matches_local_baseline():
    rows = [["Name", "Designator", "Quantity", "Footprint"], ["10kΩ", "R1", "1", "R0603"]]
    material = [["编码", "名称", "规格型号"], ["01.01.001.01832", "贴片电阻", "10kΩ±1%/R0603(A)"]]
    previous = [["物料编码", "规格型号（金蝶）", "位号", "封装"],
                ["01.01.001.01832", "10kΩ±1%/R0603(A)", "R1", "R0603"]]
    cases = (("主节点板-A222", "主节点板-A222(空)"), ("主节点板-A222（空）", "主节点板-A222(空)"),
             ("主节点板-A222(空)", "主节点板-A222(空)"), ("", None))
    for given, expected in cases:
        ws = load_workbook(io.BytesIO(convert_excel({
            "bom_rows": rows, "material_rows": material, "previous_rows": previous,
            "meta": {"pcb_name": given, "pcb_model": "GW-A222-WNM-V1.1"},
        })["data"])).active
        assert (ws["C4"].value or None) == expected
        assert ws["D4"].value == "GW-A222-WNM-V1.1"
        assert ws["I4"].value == "PCB"


def test_legacy_output_is_untouched_when_no_lineage_input():
    """不给 --old/--ref 时仍是旧工具主表（A–L 列序不变 + 末尾「精度」列），不受 v2 影响。"""
    result = convert_excel({"bom_rows": NEW_BOM, "material_rows": MATERIAL})
    ws = load_workbook(io.BytesIO(result["data"])).active
    assert ws.cell(3, 10).value == "JLC规格"
    assert ws.cell(3, 13).value == "精度"
    assert ws.max_column == 13


def test_invalid_previous_file_reports_readable_error():
    with pytest.raises(ProfileError) as exc:
        convert_excel({"bom_rows": NEW_BOM, "material_rows": MATERIAL,
                       "previous_rows": [BOM_HEADER, ["10kΩ", "R1", "1", "R0603"]]})
    assert "上一版 BOM" in exc.value.message
    assert "物料编码" in exc.value.message


def test_rows_without_lineage_behave_as_before():
    """无谱系输入时 match 不应带 previous/reference 来源。"""
    analysis = analyze_excel(NEW_BOM, MATERIAL)
    assert all(item["match"].get("source", "") == "" for item in analysis["items"])
    assert analysis["stats"]["previous"] == 0
    assert analysis["stats"]["reference"] == 0


MULTI_MATERIAL = [
    ["编码", "名称", "规格型号"],
    ["01.01.001.00001", "贴片电阻", "10kΩ±1%/R0603(A)"],
    ["30.01.001.00002", "贴片电阻", "10kΩ±1%/R0603(B)"],
    ["01.01.001.00003", "贴片电阻", "10kΩ±1%/R0805(C)"],
]


def test_multi_candidates_expand_in_place_without_bottom_zone():
    """多候选同本地版原地展开：共享序号 + 候选i/n，不再有底部候选区与图例行。"""
    rows = [["Name", "Designator", "Quantity", "Footprint"], ["10kΩ", "R1", "1", "R0603"]]
    result = convert_excel({"bom_rows": rows, "material_rows": MULTI_MATERIAL, "sort_mode": "company"})
    ws = load_workbook(io.BytesIO(result["data"])).active
    assert ws.max_row == 6  # 标题/元信息/表头/PCB 空板行 + 2 个候选行
    assert [ws.cell(row, 1).value for row in (5, 6)] == [2, 2]
    assert [ws.cell(row, 12).value for row in (5, 6)] == ["候选1/2", "候选2/2"]
    assert {ws.cell(row, 2).value for row in (5, 6)} == {"01.01.001.00001", "30.01.001.00002"}
    assert all(ws.cell(row, 9).value is None for row in (5, 6))
    # 参数候选组双蓝交替：常规列与状态列铺色，辅助列（JLC规格/Description）白底
    assert ws.cell(5, 1).fill.fgColor.rgb == "00D6E4F0"
    assert ws.cell(5, 12).fill.fgColor.rgb == "00D6E4F0"
    assert ws.cell(5, 10).fill.patternType is None and ws.cell(5, 11).fill.patternType is None
    assert result["stats"]["output_rows"] == 2
    assert not any(str(ws.cell(row, 1).value or "").startswith(("▼", "备注：")) for row in range(1, ws.max_row + 1))


def test_unmatched_suggestions_go_to_trace_sheet_not_bottom_zone():
    """未定码且型号近似：主表 D 列留空，备选型号写进 Excel校对提示。"""
    rows = [["Name", "Designator", "Quantity", "Footprint"], ["XYZ-12345", "U9", "1", "SOT-23-6"]]
    material = [["编码", "名称", "规格型号"], ["01.01.001.00010", "逻辑芯片", "XYZ-12346/SOT-23-6"]]
    result = convert_excel({"bom_rows": rows, "material_rows": material, "sort_mode": "company",
                            "include_trace": True})
    wb = load_workbook(io.BytesIO(result["data"]))
    ws = wb.active
    assert ws.max_row == 5  # 只有主表数据行，没有底部候选区/图例
    assert ws["D5"].value is None
    assert ws["B5"].fill.fgColor.rgb == "00FFFF00" and ws["D5"].fill.fgColor.rgb == "00FFFF00"
    assert ws["I5"].value is None and ws["L5"].value == "未匹配"
    trace = str(wb["Excel校对提示"]["C2"].value or "")
    assert "备选" in trace and "01.01.001.00010" in trace


def test_sort_mode_auto_is_accepted_and_resolves_by_lineage():
    """网页固定传 sort_mode="auto"：无谱系→旧主表布局；有谱系→公司规则 v2；显式 legacy 优先。"""
    rows = [["Name", "Designator", "Quantity", "Footprint"], ["10kΩ", "R1", "1", "R0603"]]
    material = [["编码", "名称", "规格型号"], ["01.01.001.01832", "贴片电阻", "10kΩ±1%/R0603(A)"]]
    previous = [["物料编码", "规格型号（金蝶）", "位号", "封装"],
                ["01.01.001.01832", "10kΩ±1%/R0603(A)", "R1", "R0603"]]
    base = {"bom_rows": rows, "material_rows": material}
    auto = load_workbook(io.BytesIO(convert_excel({**base, "sort_mode": "auto"})["data"])).active
    assert auto.max_column == 13
    with_previous = load_workbook(io.BytesIO(
        convert_excel({**base, "sort_mode": "auto", "previous_rows": previous,
                       "include_trace": True})["data"]))
    assert with_previous.active.max_column == 13
    assert with_previous.active["I5"].value is None
    assert "上一版继承" in str(with_previous["Excel校对提示"]["C2"].value)
    explicit_legacy = load_workbook(io.BytesIO(
        convert_excel({**base, "sort_mode": "legacy", "previous_rows": previous})["data"])).active
    assert explicit_legacy.max_column == 13


def test_bom_tolerance_is_extracted_from_value_and_checked_during_matching():
    """EDA 导出常把精度写在值里（'10kΩ±1%'）：导出时提取精度，匹配时只认同精度。"""
    rows = [["Name", "Designator", "Quantity", "Footprint"],
            ["10kΩ±1%", "R1", "1", "R0603"],
            ["100nF/50V/±10%", "C1", "1", "C0603"]]
    material = [["编码", "名称", "规格型号"],
                ["01.01.001.00001", "贴片电阻", "10K±1%/R0603(A)"],
                ["01.01.001.00002", "贴片电阻", "10K±5%/R0603(B)"],
                ["01.01.001.00003", "贴片电容", "100nF±5%/50V/C0603(C)"]]
    items = {i["fields"]["designator"]: i for i in analyze_excel(rows, material, sort_mode="company")["items"]}
    assert items["R1"]["fields"]["tolerance"] == "±1%"
    assert items["C1"]["fields"]["tolerance"] == "±10%"
    # ±1% 的行只认 ±1% 的料
    assert items["R1"]["match"]["level"] == "param"
    assert [c["code"] for c in items["R1"]["match"]["candidates"]] == ["01.01.001.00001"]
    # ±10% 的行库里只有 ±5%（不同精度）→ 不自动匹配，转为备选候选行
    assert items["C1"]["match"]["level"] == "alternative"
    assert [c["code"] for c in items["C1"]["match"]["candidates"]] == ["01.01.001.00003"]
    assert items["C1"]["match"]["alternative_details"][0]["tolerance_relation"] == "tighter"


def test_tolerance_mismatch_shows_alternative_rows_with_hint():
    rows = [["Name", "Designator", "Quantity", "Footprint"], ["10kΩ±1%", "R1", "1", "R0603"]]
    material = [["编码", "名称", "规格型号"], ["01.01.001.00002", "贴片电阻", "10K±5%/R0603(B)"]]
    result = convert_excel({"bom_rows": rows, "material_rows": material, "sort_mode": "company",
                            "include_trace": True})
    wb = load_workbook(io.BytesIO(result["data"]))
    ws = wb.active
    # 备选行展开：编码/规格可用，状态写 备选i/n，状态列琥珀色提示待确认
    assert ws["B5"].value == "01.01.001.00002"
    assert ws["L5"].value == "备选1/1"
    assert ws["L5"].fill.fgColor.rgb == "00FFEB9C"
    assert ws["M5"].value == "±1%"      # 「精度」列显示提取到的 BOM 精度
    trace = str(wb["Excel校对提示"]["C2"].value or "")
    assert "阻容精度不一致" in trace and "01.01.001.00002" in trace
    assert "更松" in trace or "更严" in trace
    assert result["stats"]["alternative"] == 1


def test_previous_looser_tolerance_is_not_inherited():
    """上一版 ±5% 的位号遇到本版 ±1% 要求：精度不一致不能继承，按本版值重新匹配。"""
    rows = [["Name", "Designator", "Quantity", "Footprint"], ["10kΩ±1%", "R1", "1", "R0603"]]
    material = [["编码", "名称", "规格型号"], ["01.01.001.00002", "贴片电阻", "10K±5%/R0603(B)"]]
    previous = [["物料编码", "规格型号（金蝶）", "位号", "封装"],
                ["01.01.001.00002", "10K±5%/R0603(B)", "R1", "R0603"]]
    item = analyze_excel(rows, material, previous_rows=previous)["items"][0]
    assert item["match"]["level"] == "alternative"
    assert "位号拆分" in item["fields"]["note"]
    assert item["fields"]["tolerance"] == "±1%"
    assert item["match"]["candidates"][0]["code"] == "01.01.001.00002"


def test_reference_table_requires_same_tolerance():
    rows = [["Name", "Designator", "Quantity", "Footprint"],
            ["10kΩ±1%", "R1", "1", "R0603"],
            ["10kΩ±5%", "R2", "1", "R0603"]]
    reference = [["序号", "物料编码", "物料名称", "规格型号（金蝶）", "位号", "数量", "封装", "厂商", "备注"],
                 ["1", "01.01.001.00001", "贴片电阻", "10K±1%/R0603(A)", "R90", "1", "R0603", "", ""]]
    items = {i["fields"]["designator"]: i
             for i in analyze_excel(rows, None, reference_rows=[reference])["items"]}
    # ±1% 的行同精度命中参考表
    assert items["R1"]["match"]["source"] == "reference"
    assert items["R1"]["match"]["level"] == "param"
    assert items["R1"]["match"]["candidates"][0]["code"] == "01.01.001.00001"
    # 本版要 ±5%，参考表只有 ±1%（不同精度）→ 不自动匹配，作备选候选
    assert items["R2"]["match"]["level"] == "alternative"
    assert items["R2"]["match"]["candidates"][0]["code"] == "01.01.001.00001"
    assert items["R2"]["match"]["alternative_details"][0]["tolerance_relation"] == "tighter"


def test_convert_excel_returns_effective_meta_for_default_filename():
    """返回值里的 meta 是生效后的表头（PCBA 型号可能继承自上一版 BOM）。"""
    result = convert_excel({"bom_rows": NEW_BOM, "material_rows": MATERIAL, "previous_rows": PREVIOUS})
    assert result["meta"]["pcba_name"] == "OLD-BOARD"
    assert result["meta"]["pcba_model"] == "OLD-V1.0"
