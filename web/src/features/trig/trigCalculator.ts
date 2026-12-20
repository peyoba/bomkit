/**
 * 三角函数计算核心，独立于 React、BOM、store、Worker 与网络。
 * 支持角度（度/弧度）→ sin、cos、tan，以及 asin、acos、atan → 角度。
 * 特殊角（如 90°、270°）的 tan 按 cos ≈ 0 判定为无定义。
 */
import { formatSignificant } from "../../lib/measure";

export type AngleUnit = "deg" | "rad";
export type InverseFunction = "asin" | "acos" | "atan";

export const ANGLE_UNITS: readonly {value: AngleUnit; label: string; symbol: string}[] = [
  {value: "deg", label: "度（°）", symbol: "°"},
  {value: "rad", label: "弧度（rad）", symbol: "rad"},
];

export const INVERSE_FUNCTIONS: readonly {value: InverseFunction; label: string}[] = [
  {value: "asin", label: "asin（反正弦）"},
  {value: "acos", label: "acos（反余弦）"},
  {value: "atan", label: "atan（反正切）"},
];

export const SPECIAL_ANGLES_DEG: readonly number[] = [0, 30, 45, 60, 90, 180];

function assertFinite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`${label}请输入有效的数字。`);
  return value;
}

function normalize(value: number): number {
  if (Math.abs(value) < 1e-12) return 0;
  if (Math.abs(value - 1) < 1e-12) return 1;
  if (Math.abs(value + 1) < 1e-12) return -1;
  return value;
}

export function toRadians(value: number, unit: AngleUnit): number {
  const angle = assertFinite(value, "角度");
  if (unit === "deg") return angle * Math.PI / 180;
  if (unit === "rad") return angle;
  throw new Error("未知角度单位。");
}

export function fromRadians(radians: number, unit: AngleUnit): number {
  const angle = assertFinite(radians, "弧度");
  if (unit === "deg") return angle * 180 / Math.PI;
  if (unit === "rad") return angle;
  throw new Error("未知角度单位。");
}

export interface TrigValues {
  degrees: number;
  radians: number;
  sin: number;
  cos: number;
  tan: number | null;
}

export function trigValues(value: number, unit: AngleUnit): TrigValues {
  const radians = toRadians(value, unit);
  const degrees = unit === "deg" ? value : fromRadians(radians, "deg");
  const sin = normalize(Math.sin(radians));
  const cos = normalize(Math.cos(radians));
  const tan = Math.abs(Math.cos(radians)) < 1e-12 ? null : normalize(Math.sin(radians) / Math.cos(radians));
  return {degrees, radians, sin, cos, tan};
}

export function inverseTrig(fn: InverseFunction, value: number): {degrees: number; radians: number} {
  const x = assertFinite(value, "输入值");
  if ((fn === "asin" || fn === "acos") && (x < -1 || x > 1)) {
    throw new Error(`${fn} 输入值必须在 [-1, 1] 范围内。`);
  }
  let radians: number;
  if (fn === "asin") radians = Math.asin(x);
  else if (fn === "acos") radians = Math.acos(x);
  else if (fn === "atan") radians = Math.atan(x);
  else throw new Error("未知反三角函数。");
  radians = normalize(radians);
  return {degrees: normalize(fromRadians(radians, "deg")), radians};
}

export function formatTrigValue(value: number | null): string {
  if (value === null) return "无定义";
  return formatSignificant(value, 8);
}

export function formatAngleDegrees(degrees: number): string {
  return `${formatSignificant(degrees, 8)}°`;
}

export function formatAngleRadians(radians: number): string {
  return `${formatSignificant(radians, 8)} rad`;
}
