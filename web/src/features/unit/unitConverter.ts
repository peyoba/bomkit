/**
 * 英制 ↔ 公制长度换算（只处理长度）。
 * 1 in = 25.4 mm、1 mil = 0.0254 mm 为精确定义值；不涉及铜厚(oz)、AWG 线规或面积。
 */
import { formatSignificant } from "../../lib/measure";

export type LengthUnit = "mm" | "cm" | "m" | "um" | "mil" | "inch";

export interface LengthUnitDefinition {
  unit: LengthUnit;
  label: string;
  symbol: string;
  /** 1 个该单位等于多少米（精确换算系数）。 */
  meters: number;
}

export const LENGTH_UNITS: readonly LengthUnitDefinition[] = [
  {unit: "mm", label: "毫米", symbol: "mm", meters: 0.001},
  {unit: "cm", label: "厘米", symbol: "cm", meters: 0.01},
  {unit: "m", label: "米", symbol: "m", meters: 1},
  {unit: "um", label: "微米", symbol: "µm", meters: 1e-6},
  {unit: "mil", label: "密耳", symbol: "mil", meters: 0.0000254},
  {unit: "inch", label: "英寸", symbol: "in", meters: 0.0254},
];

const BY_UNIT: Record<LengthUnit, LengthUnitDefinition> = Object.fromEntries(
  LENGTH_UNITS.map(definition => [definition.unit, definition]),
) as Record<LengthUnit, LengthUnitDefinition>;

export function unitDefinition(unit: LengthUnit): LengthUnitDefinition {
  return BY_UNIT[unit];
}

export function convertLength(value: number, from: LengthUnit, to: LengthUnit): number {
  if (!Number.isFinite(value)) throw new Error("长度数值无效。");
  return value * BY_UNIT[from].meters / BY_UNIT[to].meters;
}

/** 换算结果展示：保留 8 位有效数字，去掉 0.30000000000000004 之类的尾差。 */
export function formatLength(value: number): string {
  return formatSignificant(value, 8);
}

export interface FractionInch {
  negative: boolean;
  whole: number;
  numerator: number;
  denominator: number;
  /** 原始英寸小数。 */
  decimal: number;
  /** 最近的分数是否就是原始值。 */
  exact: boolean;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y > 0) [x, y] = [y, x % y];
  return x;
}

/** 把英寸小数换成最接近的分数（分母不超过 maxDenominator，默认 1/64）。 */
export function toFractionInch(inches: number, maxDenominator = 64): FractionInch {
  if (!Number.isFinite(inches)) throw new Error("英寸数值无效。");
  if (!Number.isInteger(maxDenominator) || maxDenominator <= 0) throw new Error("分母必须是大于 0 的整数。");
  const negative = inches < 0;
  const abs = Math.abs(inches);
  let whole = Math.floor(abs);
  let numerator = Math.round((abs - whole) * maxDenominator);
  let denominator = maxDenominator;
  if (numerator === denominator) {
    whole += 1;
    numerator = 0;
  }
  if (numerator === 0) {
    denominator = 1;
  } else {
    const divisor = gcd(numerator, denominator);
    numerator /= divisor;
    denominator /= divisor;
  }
  const approximate = whole + numerator / denominator;
  return {negative, whole, numerator, denominator, decimal: inches, exact: Math.abs(approximate - abs) < 1e-9};
}

export function formatFractionInch(fraction: FractionInch): string {
  if (fraction.whole === 0 && fraction.numerator === 0) return "0 in";
  const sign = fraction.negative ? "-" : "";
  if (fraction.whole > 0 && fraction.numerator > 0) {
    return `${sign}${fraction.whole} ${fraction.numerator}/${fraction.denominator} in`;
  }
  if (fraction.whole > 0) return `${sign}${fraction.whole} in`;
  return `${sign}${fraction.numerator}/${fraction.denominator} in`;
}

/** 分数英寸转十进制英寸；分子允许为负，分母必须为正整数。 */
export function fractionToInch(numerator: number, denominator: number): number {
  if (!Number.isInteger(numerator)) throw new Error("分子请输入整数。");
  if (!Number.isInteger(denominator) || denominator <= 0) throw new Error("分母必须是大于 0 的整数。");
  return numerator / denominator;
}

/** 常用 PCB 线宽速查（mil → mm），由同一换算函数生成。 */
export const COMMON_MIL_WIDTHS: readonly number[] = [4, 5, 6, 8, 10, 12, 15, 20];
