/**
 * 一阶 RC 低通/高通滤波器计算核心，独立于 React、BOM、store、Worker 与网络。
 *
 * 截止频率 f_c = 1 / (2πRC)（|H| = 1/√2，即 -3.01 dB 点）；时间常数 τ = RC。
 * 低通：|H| = 1 / √(1 + (f/f_c)²)，相移 φ = -atan(f/f_c)。
 * 高通：|H| = (f/f_c) / √(1 + (f/f_c)²)，相移 φ = atan(f_c/f)。
 * 10–90% 上升时间（低通阶跃响应）≈ τ·ln(9)。
 *
 * 理想一阶 RC 模型，未计信号源内阻、负载、元件容差与寄生参数。
 */
import { formatSignificant } from "../../lib/measure";

export type RcFilterType = "lowpass" | "highpass";
export type ResistanceUnit = "ohm" | "kohm" | "mohm";
export type CapacitanceUnit = "pf" | "nf" | "uf" | "mf" | "f";
export type FrequencyUnit = "hz" | "khz" | "mhz";

export interface UnitDefinition<U extends string> {
  unit: U;
  label: string;
  symbol: string;
  scale: number;
}

export const RESISTANCE_UNITS: readonly UnitDefinition<ResistanceUnit>[] = [
  {unit: "ohm", label: "Ω", symbol: "Ω", scale: 1},
  {unit: "kohm", label: "kΩ", symbol: "kΩ", scale: 1e3},
  {unit: "mohm", label: "MΩ", symbol: "MΩ", scale: 1e6},
];

export const CAPACITANCE_UNITS: readonly UnitDefinition<CapacitanceUnit>[] = [
  {unit: "pf", label: "pF", symbol: "pF", scale: 1e-12},
  {unit: "nf", label: "nF", symbol: "nF", scale: 1e-9},
  {unit: "uf", label: "µF", symbol: "µF", scale: 1e-6},
  {unit: "mf", label: "mF", symbol: "mF", scale: 1e-3},
  {unit: "f", label: "F", symbol: "F", scale: 1},
];

export const FREQUENCY_UNITS: readonly UnitDefinition<FrequencyUnit>[] = [
  {unit: "hz", label: "Hz", symbol: "Hz", scale: 1},
  {unit: "khz", label: "kHz", symbol: "kHz", scale: 1e3},
  {unit: "mhz", label: "MHz", symbol: "MHz", scale: 1e6},
];

function assertPositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须大于 0。`);
  return value;
}

function scaleOf<U extends string>(units: readonly UnitDefinition<U>[], unit: U, label: string): number {
  const found = units.find(definition => definition.unit === unit);
  if (!found) throw new Error(`未知${label}单位。`);
  return found.scale;
}

export function resistanceToOhms(value: number, unit: ResistanceUnit): number {
  return assertPositive(value, "电阻") * scaleOf(RESISTANCE_UNITS, unit, "电阻");
}

export function capacitanceToFarads(value: number, unit: CapacitanceUnit): number {
  return assertPositive(value, "电容") * scaleOf(CAPACITANCE_UNITS, unit, "电容");
}

export function frequencyToHertz(value: number, unit: FrequencyUnit): number {
  return assertPositive(value, "频率") * scaleOf(FREQUENCY_UNITS, unit, "频率");
}

export function cutoffFrequencyHz(resistanceOhms: number, capacitanceFarads: number): number {
  const resistance = assertPositive(resistanceOhms, "电阻");
  const capacitance = assertPositive(capacitanceFarads, "电容");
  return 1 / (2 * Math.PI * resistance * capacitance);
}

export function timeConstantSeconds(resistanceOhms: number, capacitanceFarads: number): number {
  const resistance = assertPositive(resistanceOhms, "电阻");
  const capacitance = assertPositive(capacitanceFarads, "电容");
  return resistance * capacitance;
}

export function capacitanceForCutoff(cutoffHz: number, resistanceOhms: number): number {
  const cutoff = assertPositive(cutoffHz, "目标截止频率");
  const resistance = assertPositive(resistanceOhms, "电阻");
  return 1 / (2 * Math.PI * cutoff * resistance);
}

export function resistanceForCutoff(cutoffHz: number, capacitanceFarads: number): number {
  const cutoff = assertPositive(cutoffHz, "目标截止频率");
  const capacitance = assertPositive(capacitanceFarads, "电容");
  return 1 / (2 * Math.PI * cutoff * capacitance);
}

export function riseTimeSeconds(timeConstantSec: number): number {
  const timeConstant = assertPositive(timeConstantSec, "时间常数");
  return timeConstant * Math.log(9);
}

export interface RcResponse {
  frequencyRatio: number;
  magnitude: number;
  gainDb: number;
  attenuationDb: number;
  phaseDeg: number;
}

export function rcResponse(filterType: RcFilterType, frequencyHz: number, cutoffHz: number): RcResponse {
  const frequency = assertPositive(frequencyHz, "信号频率");
  const cutoff = assertPositive(cutoffHz, "截止频率");
  if (filterType !== "lowpass" && filterType !== "highpass") throw new Error("未知的滤波器类型。");
  const ratio = frequency / cutoff;
  const denominator = Math.hypot(1, ratio);
  const magnitude = filterType === "lowpass" ? 1 / denominator : ratio / denominator;
  const phaseDeg = filterType === "lowpass"
    ? -Math.atan(ratio) * 180 / Math.PI
    : Math.atan2(1, ratio) * 180 / Math.PI;
  const gainDb = 20 * Math.log10(magnitude);
  if (![ratio, magnitude, gainDb, phaseDeg].every(Number.isFinite)) {
    throw new Error("频率响应超出可计算范围，请检查输入。");
  }
  return {frequencyRatio: ratio, magnitude, gainDb, attenuationDb: -gainDb, phaseDeg};
}

// ── 展示格式化：按工程前缀自动切换单位 ───────────────────────────────────────
export function formatFrequency(hz: number): string {
  if (hz >= 1e9) return `${formatSignificant(hz / 1e9, 5)} GHz`;
  if (hz >= 1e6) return `${formatSignificant(hz / 1e6, 5)} MHz`;
  if (hz >= 1e3) return `${formatSignificant(hz / 1e3, 5)} kHz`;
  return `${formatSignificant(hz, 5)} Hz`;
}

export function formatResistance(ohms: number): string {
  if (ohms >= 1e6) return `${formatSignificant(ohms / 1e6, 5)} MΩ`;
  if (ohms >= 1e3) return `${formatSignificant(ohms / 1e3, 5)} kΩ`;
  return `${formatSignificant(ohms, 5)} Ω`;
}

export function formatCapacitance(farads: number): string {
  if (farads >= 1) return `${formatSignificant(farads, 5)} F`;
  if (farads >= 1e-3) return `${formatSignificant(farads / 1e-3, 5)} mF`;
  if (farads >= 1e-6) return `${formatSignificant(farads / 1e-6, 5)} µF`;
  if (farads >= 1e-9) return `${formatSignificant(farads / 1e-9, 5)} nF`;
  return `${formatSignificant(farads / 1e-12, 5)} pF`;
}

export function formatTime(seconds: number): string {
  if (seconds >= 1) return `${formatSignificant(seconds, 5)} s`;
  if (seconds >= 1e-3) return `${formatSignificant(seconds / 1e-3, 5)} ms`;
  if (seconds >= 1e-6) return `${formatSignificant(seconds / 1e-6, 5)} µs`;
  if (seconds >= 1e-9) return `${formatSignificant(seconds / 1e-9, 5)} ns`;
  return `${formatSignificant(seconds / 1e-12, 5)} ps`;
}

export function formatSigned(value: number, digits = 5): string {
  if (!Number.isFinite(value)) throw new Error("无法格式化非有限数值。");
  if (Math.abs(value) < 1e-12) return "0";
  const text = formatSignificant(Math.abs(value), digits);
  return value > 0 ? `+${text}` : `-${text}`;
}
