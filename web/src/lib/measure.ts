/** 独立工具共用的数值输入解析与展示格式化，不依赖 React、BOM、store 或 Worker。 */

export function parseNumberInput(raw: string, label: string): number {
  const text = raw.trim();
  const value = Number(text);
  if (!text || !Number.isFinite(value)) throw new Error(`${label}请输入有效的数字。`);
  return value;
}

export function parsePositiveNumber(raw: string, label: string): number {
  const value = parseNumberInput(raw, label);
  if (value <= 0) throw new Error(`${label}请输入大于 0 的有效数字。`);
  return value;
}

export function parseNonNegativeNumber(raw: string, label: string): number {
  const value = parseNumberInput(raw, label);
  if (value < 0) throw new Error(`${label}请输入大于或等于 0 的有效数字。`);
  return value;
}

export function parseIntegerInput(raw: string, label: string): number {
  const text = raw.trim();
  if (!/^[+-]?\d+$/.test(text)) throw new Error(`${label}请输入整数。`);
  const value = Number(text);
  if (!Number.isSafeInteger(value)) throw new Error(`${label}超出可处理的整数范围。`);
  return value;
}

/** 按有效数字格式化，用来消除浮点尾差并限制展示长度。 */
export function formatSignificant(value: number, digits = 5): string {
  if (!Number.isFinite(value)) throw new Error("无法格式化非有限数值。");
  if (value === 0) return "0";
  return Number(value.toPrecision(digits)).toString();
}
