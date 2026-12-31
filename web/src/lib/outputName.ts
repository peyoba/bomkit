/** 默认下载文件名：`<PCBA型号>-BOM清单-<当天日期YYYYMMDD>.xlsx`。
 *
 * 与 Python 侧 `bomcore.excel_api.default_output_filename` 同一规则（CLI 也用那个），
 * PCBA 型号为空时退回输入文件名，都为空时用 `BOM清单-日期`。
 */
const BOM_LIST_WORD = "BOM清单";

/** 去掉 Windows 文件名不允许的字符与首尾空格/点。 */
function safePart(text: string): string {
  return (text || "").trim().replace(/[\\/:*?"<>|\r\n\t]+/g, "_").replace(/^[ .]+|[ .]+$/g, "");
}

export function defaultOutputName(pcbaModel: string, fallback = "", now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const prefix = safePart(pcbaModel) || safePart(fallback);
  const base = prefix ? `${prefix}-${BOM_LIST_WORD}-${stamp}` : `${BOM_LIST_WORD}-${stamp}`;
  return `${base}.xlsx`;
}

/** 不带 `.xlsx` 的默认文件名（输入框占位用；后缀由界面单独显示）。 */
export function defaultOutputBaseName(pcbaModel: string, fallback = "", now: Date = new Date()): string {
  return defaultOutputName(pcbaModel, fallback, now).replace(/\.xlsx$/i, "");
}
