"""公司主表黄金签名：只比较语义样式，不比较openpyxl内部styleId。"""

import hashlib
import json
import xml.etree.ElementTree as ET
from copy import copy

from openpyxl.xml.functions import tostring


def _style_xml(obj) -> str:
    """把样式对象序列化成与 openpyxl XML 后端无关的规范文本。

    openpyxl 装了 lxml 就切 lxml 后端（自闭合标签等写法与标准库不同），同一份样式
    摘要会随环境变化。这里先 tostring，再交给标准库 ElementTree 重新输出，
    保证本机/CI/有无 lxml 得到完全相同的签名。
    """
    raw = tostring(copy(obj).to_tree())
    if isinstance(raw, bytes):
        raw = raw.decode()
    return ET.tostring(ET.fromstring(raw), encoding="unicode")


def sheet_signature(ws):
    cells = {}
    for row in ws:
        for cell in row:
            style = [
                _style_xml(getattr(cell, name))
                for name in ("font", "fill", "border", "alignment", "protection")
            ]
            style.append(cell.number_format)
            digest = hashlib.sha256(json.dumps(style, ensure_ascii=False).encode()).hexdigest()[:20]
            cells[cell.coordinate] = [cell.value, cell.data_type, digest]
    return {
        "rows": ws.max_row,
        "cols": ws.max_column,
        "cells": cells,
        "merges": sorted(str(v) for v in ws.merged_cells.ranges),
        "widths": {k: v.width for k, v in ws.column_dimensions.items()},
        "heights": {str(k): v.height for k, v in ws.row_dimensions.items()},
    }
