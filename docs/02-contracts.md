# 02 · 契约文档（v1，冻结）

> 本文档是所有代理的共同依据。**开工后不得擅自修改**；发现缺陷向任务分发者报告。所有 JSON 字段名以本文为准，Python 与 TypeScript 侧命名保持一致（snake_case）。

## 1. 标准中间模型（Canonical Model）

一切输入映射到该模型，一切输出从该模型渲染。避免 N×M 格式两两适配。

### 1.1 BomItem（BOM 行，分组合并后）

| 字段 | 类型 | 说明 | 旧工具对应列 |
|---|---|---|---|
| `designator` | str | 位号，合并后逗号+空格分隔，自然排序（R1, R2, R10） | Designator |
| `qty` | float | 数量，分组求和 | Quantity |
| `value` | str | 元件值/名称（如 `10kΩ`、`100nF`、器件名） | Name |
| `footprint` | str | 封装 | Footprint |
| `mpn` | str | 制造商料号/器件型号 | Device |
| `manufacturer` | str | 厂商 | Manufacturer |
| `description` | str | 描述/备注（含 DNP 原始标记） | Comment |
| `category` | str | 元件类别 | Secondary Category |
| `tolerance` | str | 精度（如 `±1%`；无精度列时从 `value`/`description` 提取，如 `10kΩ±1%`、`100nF/50V/±10%`） | Tolerance |
| `dnp` | bool | 是否不贴装 | 由 Comment 含 `DNP` 推导 |
| `extras` | dict[str,str] | 未映射的源列原值（列名→值），透传不丢失 | — |

### 1.2 MaterialItem（物料库条目）

| 字段 | 类型 | 说明 | 金蝶对应列 |
|---|---|---|---|
| `code` | str | 物料编码（保留前导零，如 `01.0101`） | 编码 |
| `name` | str | 物料名称 | 名称 |
| `spec` | str | 规格型号（匹配主键） | 规格型号 |
| `status` | str | `enabled` / `disabled`（disabled 条目加载时跳过） | 禁用状态=是 → disabled |
| `category` | str | 物料类别（可空） | — |
| `extras` | dict[str,str] | 未映射源列透传 | — |

### 1.3 必填与可选

- BOM 输入至少映射：`designator`、`qty`、`value`、`footprint`。缺任一 → analyze 返回 `INVALID_PROFILE` 错误。
- 物料库输入至少映射：`code`、`spec`。
- 其余字段可不映射（引擎按空值处理并降级相应能力，如无 `tolerance` 列，会先从 `value`/`description` 提取阻容精度；仍提取不到时参数匹配不核对精度）。

## 2. 行数据传输格式（rows）

前端（SheetJS）与 CLI（openpyxl）读取文件后统一转为：

```json
{
  "rows": [["Name", "Designator", "Quantity", "Footprint"],
           ["10kΩ", "R1",         "2",        "R0603"]],
  "sheet_name": "Sheet1"
}
```

规则（两端必须一致）：
1. `rows` 为行数组的数组，全部单元格转为**字符串**；空单元格为 `""`。
2. SheetJS 侧：`sheet_to_json(ws, {header: 1, raw: false, defval: ""})`，优先取格式化文本 `cell.w`，兜底 `String(cell.v)`。**禁止 raw:true**——金蝶编码 `01.0101` 会被数字化为 `1.0101`（前导零丢失事故，旧工具用 `dtype=str` 防御的就是这个）。
3. openpyxl 侧（CLI）：`str(cell.value)`，`None` → `""`；日期等特殊类型按显示文本处理。
4. 多 sheet 文件：默认取第一个非空 sheet；前端允许用户切换 sheet 后重新 detect。

## 3. Profile 格式

三种 `kind` 同构，JSON 存储。localStorage key 规则：`bomkit.profile.{kind}.{uuid}`。

### 3.1 `bom_input` / `material_input`

```json
{
  "schema_version": 1,
  "kind": "bom_input",
  "id": "uuid-v4",
  "name": "嘉立创EDA 专业版",
  "builtin": false,
  "header_fingerprint": "sha256-hex",
  "header_row_index": 0,
  "column_map": {
    "Name": "value",
    "Designator": "designator",
    "Quantity": "qty",
    "Footprint": "footprint",
    "Device": "mpn",
    "Manufacturer": "manufacturer",
    "Comment": "description",
    "Secondary Category": "category",
    "Tolerance": "tolerance"
  },
  "options": {
    "dnp_markers": ["DNP"],
    "skip_disabled": true
  }
}
```

- `column_map` 键 = 源表头原文（trim 后），值 = 中间模型字段 ID；未列出的源列进 `extras`。
- `options.dnp_markers`：description 中命中任一标记（大小写不敏感）即 `dnp=true`。
- `options.skip_disabled`：仅 material_input 有效。
- `builtin: true` 的预设由 `core/src/bomcore/presets/` 提供，不可被用户覆盖（复制后另存）。

### 3.2 `output_template`

```json
{
  "schema_version": 1,
  "kind": "output_template",
  "id": "uuid-v4",
  "name": "公司PCBA模板",
  "builtin": false,
  "base_xlsx_b64": "<base64 或 null>",
  "sheet_index": 0,
  "data_start_row": 5,
  "columns": {
    "A": "seq", "B": "code", "C": "material_name", "D": "material_spec",
    "E": "designator", "F": "qty", "G": "footprint", "H": "manufacturer",
    "I": null, "J": "mpn", "K": "description", "L": "match_status"
  },
  "meta_cells": { "B2": "material_code", "D2": "pcba_name", "G2": "pcba_model" },
  "fixed_rows": [
    { "cells": { "A": "{seq}", "C": "{pcb_name}", "D": "{pcb_model}", "I": "PCB" } }
  ],
  "style": {
    "borders": true,
    "status_colors": true,
    "missing_highlight": true,
    "dnp_highlight": true,
    "row_height_auto": true
  }
}
```

- `columns` 值域：中间模型字段 ID、匹配结果字段（`code`、`material_name`、`material_spec`、`match_status`）、`seq`（序号）、`null`（留空列）。
- `base_xlsx_b64` 非空时：openpyxl 加载该模板，保留 `data_start_row` 之前的全部内容与样式，从 `data_start_row` 起写入 fixed_rows + 数据行；为空时：程序化生成表头（内置默认模板专用路径，复刻旧工具样式）。
- `fixed_rows`：数据区顶部的固定行（如 PCB 空板行）。`{xxx}` 占位符从 render 的 `meta` 取值；`{seq}` 为自动序号。数据行序号在 fixed_rows 之后接续。
- `meta_cells`：把 meta 值写入模板指定单元格（用于表头第 2 行这类元数据区）。

### 3.3 匹配配置（match_config，不属于 Profile，随 analyze 传入）

```json
{
  "levels": {
    "exact": true,
    "model": true,
    "substring": { "enabled": true, "min_len": 6 },
    "clean_retry": true,
    "param": { "enabled": true, "use_package": true, "use_tolerance": true }
  },
  "candidate_priority_prefix": "01.",
  "non_component_keywords": ["hole", "test-point", "test_point", "fiducial", "mounting_hole"]
}
```

以上为默认值；UI"高级设置"面板暴露，普通用户不感知。

## 4. 表头指纹与自动复用

### 4.1 归一化（normalize_header）

对每个表头字符串：Unicode NFKC → trim → 连续空白折叠为单个空格 → 小写。

### 4.2 指纹（fingerprint）

`sha256("\x1f".join(sorted(set(normalized_headers))))` 的 hex。空表头忽略。

### 4.3 复用策略（前端 lib/profiles.ts）

1. 精确命中（指纹相等）→ 自动套用该 Profile，向导映射步骤直接展示"已应用配置 X，可修改"。
2. 无精确命中 → 计算与已存 Profile 表头集合的 Jaccard 相似度，≥ 0.8 的作为"相似配置"推荐，用户一键套用后仅需补差异列。
3. 都没有 → 走 detect 词库自动猜测。

## 5. 表头探测与列名猜测（detect 算法定义）

TS 与 Python 双实现必须遵守同一定义，共享测试用例（`core/tests/fixtures/detect_cases.json`）。

### 5.1 表头行探测

扫描前 10 行，对每行打分：`score = 非空单元格数 × 1 + 命中别名词库的单元格数 × 3`，且要求该行下方至少 1 行数据。取最高分行；平分取最靠上。全部为 0 分 → 返回第 0 行 + `low_confidence` 标记。

### 5.2 列名猜测

1. 别名词库精确命中（归一化后相等）→ confidence `high`。
2. 词库包含式命中（表头包含别名或别名包含表头，长度 ≥ 2）→ confidence `medium`。
3. 内容验证修正：对候选列取前 20 个非空样本做正则验证，验证失败则降为 `low`：
   - `designator`：≥ 60% 样本匹配 `^[A-Za-z]{1,4}\d+$`（允许逗号分隔多值）
   - `qty`：≥ 90% 样本可解析为数字
   - `code`（物料编码）：≥ 60% 样本匹配 `^[0-9][0-9.\-]*$`
4. 未命中列 → `guess_field: null`。

### 5.3 别名词库（aliases/*.json 数据格式）

```json
{
  "field": "designator",
  "aliases": ["designator", "位号", "reference", "refdes", "ref", "位置", "标号"]
}
```

初始词库覆盖字段见 1.1/1.2 全部字段；来源与扩充责任见任务卡 T3。

## 6. Worker API（JS ↔ Pyodide 桥接）

Worker 消息协议：`{ id, fn, args }` 请求 / `{ id, ok, result | error }` 响应。三个函数：

### 6.1 `detect(rows, kind) → DetectResult`

```json
{
  "header_row_index": 0,
  "low_confidence": false,
  "columns": [
    { "col_index": 0, "source": "Name", "guess_field": "value",
      "confidence": "high", "samples": ["10kΩ", "100nF", "STM32F103C8T6"] }
  ]
}
```

### 6.2 `analyze(bom_rows, material_rows, bom_profile, material_profile, match_config) → AnalyzeResult`

`material_rows`/`material_profile` 可为 null（跳过匹配）。返回：

```json
{
  "items": [
    {
      "row_id": 0,
      "fields": { "designator": "R1, R2", "qty": 2, "value": "10kΩ",
                  "footprint": "R0603", "mpn": "0603WAF1002T5E",
                  "manufacturer": "UNI-ROYAL", "description": "",
                  "category": "电阻", "tolerance": "±1%", "dnp": false },
      "match": {
        "level": "exact",
        "status_text": "精确匹配",
        "confidence": "high",
        "candidates": [ { "code": "01.010203", "name": "贴片电阻", "spec": "10KΩ±1%/0603" } ],
        "selected": 0,
        "manual_code": null
      }
    }
  ],
  "stats": { "total": 120, "matched": 96, "low_confidence": 5, "param": 8,
             "multi": 4, "unmatched": 5, "non_component": 2 }
}
```

约定：
- `items` 顺序 = 输出顺序（引擎已完成分组合并与排序）。
- `match.level` 枚举：`exact` | `model` | `substring` | `param` | `multi` | `none` | `non_component` | `skipped`（未提供物料库）。
- `multi` 时 `candidates` 长度 > 1，`selected` 为引擎默认推荐索引（优先 `candidate_priority_prefix`）；用户在预览中改 `selected` 或填 `manual_code`。
- `manual_code` 非空时优先于 `selected` 生效。
- `qty` 为数值，其余 fields 为字符串。

### 6.3 `render(final_items, output_profile, meta) → bytes`

- `final_items`：analyze 返回的 `items`（含用户修改后的 `selected`/`manual_code`）。
- `meta`：`{ "pcba_name": "", "pcba_model": "", "pcb_name": "", "pcb_model": "", "material_code": "" }`，键集合开放（output_template 的占位符/meta_cells 引用什么就传什么）。
- 返回 xlsx 字节；JS 侧收到 Uint8Array 后 Blob 下载。文件名规则（2026-12 起，网页与 CLI 同一规则）：
  `<PCBA型号>-BOM清单-<当天日期YYYYMMDD>.xlsx`，例如 `GW-A223-WK-01-V1.0-BOM清单-20261231.xlsx`。
  PCBA 型号为空时退回输入文件名，都为空时用 `BOM清单-YYYYMMDD.xlsx`；文件名非法字符替换为 `_`。
  规则实现：Python `bomcore.excel_api.default_output_filename`（CLI 默认输出，同名追加 `_1`）、
  网页 `web/src/lib/outputName.ts`（下载，PCBA 型号用 core 返回的生效值，含继承自上一版的型号）。

### 6.4 错误格式

```json
{ "error": { "code": "INVALID_PROFILE", "message": "BOM 映射缺少必填字段: qty" } }
```

`code` 枚举：`INVALID_PROFILE` | `INVALID_ROWS` | `MISSING_REQUIRED_FIELD` | `BAD_TEMPLATE` | `INTERNAL`。message 用中文、面向最终用户可直接展示。

## 7. 匹配状态 → 颜色（预览 UI 与导出 Excel 必须一致）

| level / 情形 | 状态文字 | 颜色（hex 填充） |
|---|---|---|
| exact / model | 精确匹配 / 型号匹配 | `C6EFCE` 绿 |
| substring | 料号匹配（低置信，需人工确认） | `FFEB9C` 琥珀 |
| param（唯一） | 参数匹配 | `BDD7EE` 蓝 |
| multi（普通候选行） | 候选i/N | `FFE0B2` / `FFF3E0` 橙交替 |
| multi（参数候选行） | 候选i/N | `D6E4F0` / `E9EFF7` 浅蓝交替 |
| none | 未匹配 | `FFC7CE` 红 |
| non_component | 非物料 | `D9D9D9` 灰 |
| 编码/规格缺失单元格 | — | `FFFF00` 黄（单元格级） |
| dnp=true | — | `E6B8AF` 暗红（description 单元格） |

导出时 `multi` 行为：若用户已选定（`selected` 唯一或 `manual_code` 非空）则输出单行；未处理的 multi 行按旧工具行为展开为候选多行并交替着色（style.status_colors=true 时）。

## 8. 契约 fixture

`core/tests/fixtures/contract/` 下提供（T0 任务产出）：
- `bom_rows.json`、`material_rows.json`：合成输入
- `profiles.json`：三种 kind 各一份示例
- `analyze_expected.json`：上述输入的期望 analyze 输出
- `detect_cases.json`：探测算法共享测试用例（TS/Python 双端跑同一份）

web 端在真实 core 就绪前用这些 fixture mock Worker 响应。

---

## 附录 A · v1.1 增量（向后兼容，2026-11）

> 第 1–8 节内容不变，v1.1 只做**新增**：不改变既有字段语义、不改变"不给谱系输入时的旧输出"。
> 未使用新参数的既有调用方（Web 向导、`bomkit <bom>` 单文件命令）行为与 v1 完全一致。

### A.1 新增输入：谱系行（previous_rows / reference_rows）

`convert_excel(args)` 新增三个可选键：

```json
{
  "previous_rows": "[[\"物料编码\",\"规格型号（金蝶）\",\"位号\",…], …] | null",
  "reference_rows": ["<rows-JSON>", "…"],
  "sort_mode": "auto | legacy | company",
  "include_raw_model": false
}
```

- `include_raw_model`（布尔，默认 `false`）：仅影响 v2 主表——`false` 输出 13 列（本地旧工具 A–L 基线 + 末尾 `精度` 列）；
  `true` 在 J 列插入"原始BOM型号（核对后删）"，JLC规格/Description/匹配状态顺延为 K/L/M，精度为 N（14 列）。

- 两个行集都遵循第 2 节 rows 规则（全字符串、空值为 `""`），内容是**已定稿的成品 PCBA BOM**：
  至少含 `物料编码`、`规格型号（金蝶）`、`位号` 三列表头；表头行可在前 30 行内任意位置。
- `previous_rows`（上一版 BOM）：按**位号联结**继承编码——封装一致、位号有交集、值等价且精度一致才信任；
  值等价用阻容物理值换算（`0.047uF == 47nF`、`10R == 10Ω`、裸值 `499` 按 R 封装解析）。
  上一版编码在当前金蝶表里不存在时（死编码），排除该码后按本版型号/参数重新检索。
- `reference_rows`（物料参考表，可多份）：**不看位号**，按型号（精确/核心段/子串+封装守卫）
  或阻容参数（值 → 封装，精度必须一致）直接查编码。
- **阻容精度（2026-12）**：BOM 没有精度列时从 `value`/`description` 提取精度
  （`10kΩ±1%`、`100nF/50V/±10%`、`RES 10K 1% 0402`），物料规格支持 `±1%` 与尾字母码
  （`RC-0402-470K-F`=1%、`CC-0201-100nF-10V-K`=10%，电容 B/C/D 为绝对 pF 公差不计入）。
  参数匹配/参考表/上一版继承都要求精度一致（`compare_tolerance == 'same'`）：精度不一致
  （更严/更松/未标精度）的同值料**不自动匹配**，改为返回 `alternatives`（带 `tolerance` 与
  `tolerance_relation`），主表展开为 `备选i/n` 行交人工确认。
- 匹配优先级：上一版位号联结 → 参考表 → 金蝶物料库级联。
- 行集不符（缺必需表头）时返回 `INVALID_PROFILE`，message 指明"不是成品 PCBA BOM"。

### A.2 输出模板 v2（`sort_mode=company` 或给了谱系输入时启用）

默认列结构（13 列，`columns` 键 A–M：本地旧工具 A–L 基线 + 末尾 `精度` 列）：

| 列 | 字段 | 宽 | 说明 |
|---|---|---|---|
| A | `seq` | 6 | 序号，按 A.4 排序后连续编号（多候选共享同一序号） |
| B | `code` | 16 | 物料编码（缺码 `FFFF00` 黄） |
| C | `material_name` | 17 | 物料名称（系统优先，缺失回退类别） |
| D | `material_spec` | 47 | 规格型号（金蝶）；未匹配**留空**（`FFFF00` 黄） |
| E | `designator` | 60 | 位号（唯一允许换行的列） |
| F | `qty` | 8 | 数量 |
| G | `footprint` | 13 | 封装 |
| H | `manufacturer` | 15 | 厂商 |
| I | — | 10 | 备注：数据行留空，仅 PCB 空板行写 `PCB` |
| J | `mpn` | 30 | JLC规格 / 器件型号 |
| K | `description` | 15 | Description（DNP 时单元格标 `E6B8AF` 暗红） |
| L | `match_status` | 14 | 匹配状态文字 |
| M | `tolerance` | 10 | 精度：BOM 提取到的阻容精度（`±1%` 等；非阻容或未标注留空） |

`include_raw_model=true` 时插入 `J=source_text`（原始BOM型号（核对后删），宽 14），
JLC规格/Description/匹配状态顺延为 K/L/M（宽 30/15/14），`精度` 为 N（宽 10），共 14 列。

- **候选原地展开**：多候选按唯一编码连续展开成多行、共享 `序号`，状态依次写 `候选i/n`；
  未定码行的备选型号不再单独成区，改写到 `Excel校对提示`。
- **处理日志**（`【上一版继承】`/`【位号拆分】`/匹配方式/备选/组内差异/警告）全部写入
  `Excel校对提示`（`主表序号` 按最终序号回填），主表备注列保持空白。
- 行高：`max(15, (len(位号)//60 + 1) * 15)`，不再因备注文本撑高行。
- 匹配状态文案：`精确匹配`、`料号匹配`、`型号匹配`、`参数匹配`、`候选i/n`、`备选i/n`、`未匹配`、`非物料`；
  上一版继承与参考表命中按命中级归入上述文案，来源记入提示页。`备选i/n` 表示同值但精度不一致
  的候选行（不自动匹配，交人工确认，状态列 `FFEB9C` 琥珀色）。
- 头两行与空板行：R1 高 25、R2 高 20，合并 `A1:M1`、`D2:E2`、`G2:M2`（带原始BOM型号列时为 `…:N`）；
  空板行 C4 = `<PCB空板名称>(空)`（半角括号，名称为空时不拼接）。

### A.3 配色 v2（与 A.2 配套；覆盖第 7 节状态色的公司口径）

| 情形 | 着色 |
|---|---|
| 常规行（精确/型号/料号/参数匹配） | 正文无底色；仅状态列：精确/型号/料号 `C6EFCE`，参数 `BDD7EE` |
| 未匹配 | B、D 两列 `FFFF00` 黄；状态列 `FFC7CE` |
| 多候选组 | 组交替色只铺 A–I 与状态列，辅助列（JLC规格/Description/精度，及可选的原始BOM型号）白底；<br>料号/型号类 `FFE0B2` / `FFF3E0`，参数类 `D6E4F0` / `E9EFF7`，按组序奇偶交替 |
| 备选组（精度不一致） | 同多候选组的交替底色 + 状态列 `FFEB9C` 琥珀（状态文案 `备选i/n`）；编码/规格列不标黄 |
| 非物料（测试点/孔位等） | 整行 `EDEDED` 灰；状态列 `D9D9D9` |
| DNP（不贴装） | 整行 `EDEDED` 灰（覆盖候选组色）；Description 单元格 `E6B8AF` 暗红 |

### A.4 排序规则（公司口径）

1. `DNP` 项整段放最后；测试点/孔位等非物料与空类别项排在其前（"正常 → 非物料/空类别 → DNP"）。
2. 正常项按类别分组：类别取 BOM 的 `Secondary Category` **原文**（含括号补充，如
   `场效应管(MOSFET)` 命中 `MOSFET`），按内置 `COMPONENT_ORDER` 关键词表映射，未识别归 11。
3. 同类别内按 BOM `Name`（元件值/型号）文本升序，空值排在有值之后（对齐旧工具 pandas NaN 置后）。
4. 多候选组随所属元件整体移动；"需新建编码"与模糊匹配项不单独挪动，靠状态与底色标注。

### A.5 CLI 新增参数

```bash
bomkit <新版BOM.xlsx> [-m 物料表.xlsx] [--old 上一版成品BOM.xlsx] \
       [--ref 参考表1.xlsx] [--ref 参考表2.xlsx] [--sort auto|legacy|company] \
       [--with-trace] [--with-raw-model] [-o 输出.xlsx]
```

- `--old` / `--ref` 会自动挑选文件中含 `物料编码/规格型号/位号` 表头的工作表。
- `--sort auto`（默认）：给了 `--old`/`--ref` 即用公司规则 v2，否则保持旧工具排序与主表布局（13 列含末尾 `精度` 列）。
- `--with-trace`：附 `原始输入`、`Excel校对提示` 两页，不改主表。
- `--with-raw-model`：仅对 v2 生效，追加"原始BOM型号（核对后删）"列（14 列）；默认不附带（13 列，同 A.2）。

### A.6 v1.1 变更记录

1. 新增 `bomcore.lineage`（谱系加载、位号联结、参考表检索、备选推荐、v2 排序）。
2. `parse_bom_rc_value(name, footprint=None)` 增补：封装以 `R` 开头时把裸数值（`499`、`1k`）解析为电阻。
   不传 `footprint` 时行为与 v1 完全一致。
3. 2026-12 Excel 输出优化（A.2–A.4 已按此更新）：v2 主表默认列结构对齐本地旧工具，
   `原始BOM型号` 列改为 `include_raw_model` 可选；多候选原地展开并移除底部候选区/图例行；
   备注列留空、日志进 `Excel校对提示`；配色回归状态列分级 + DNP/非物料整行浅灰；
   排序改为 `COMPONENT_ORDER` 分类基线。`sort_mode=legacy` 与不给谱系输入的旧路径排序不变。
4. `render._write_builtin_header` 支持 `output_template.headers` / `column_widths` 覆盖内置表头与列宽
   （缺省行为不变），供 A.2 的模板使用。
5. 验收测试：`core/tests/test_lineage.py`（继承/死码/位号拆分/裸值/参考表/排序/底色/候选原地展开/输入校验）。
6. 阻容精度（2026-12，A.1–A.3 已更新）：BOM 精度列缺失时从 `value`/`description` 提取精度，
   物料规格支持 `±1%` 与尾字母码（`RC-0402-470K-F`=1%）；参数匹配/参考表/上一版继承要求
   精度一致（`compare_tolerance`），不一致的同值料改为备选候选行 `备选i/n`；主表末尾追加
   `M=精度` 列（默认 13 列，`--with-raw-model` 时 14 列），A–L 公司基线列序与样式不变，
   默认路径（无谱系输入）同样追加该列。`tests/fixtures/excel_legacy_golden.json` 已按新布局重录。
