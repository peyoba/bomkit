/**
 * 电容时间常数计算核心，独立于 React、BOM、store、Worker 与网络。
 *
 * τ = R × C；截止频率 f_c = 1 / (2πτ)；低通 10–90% 上升时间 ≈ τ·ln(9)；5τ 稳定时间 = 5τ。
 * 充电：V(t) = Vs·(1 − e^(−t/τ))，t = −τ·ln(1 − Vt/Vs)（0 ≤ Vt < Vs）。
 * 放电：V(t) = V0·e^(−t/τ)，t = −τ·ln(Vt/V0)（0 < Vt ≤ V0）。
 *
 * 理想一阶 RC 模型，未计信号源内阻、负载、元件容差、ESR 与漏电。
 */
import { formatSignificant } from "../../lib/measure";

export type ResistanceUnit = "ohm" | "kohm" | "mohm";
export type CapacitanceUnit = "pf" | "nf" | "uf" | "mf" | "f";
export type TimeUnit = "ns" | "us" | "ms" | "s";
export type ChargeMode = "charge" | "discharge";
export type SolveMode = "time_to_voltage" | "voltage_to_time";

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

export const TIME_UNITS: readonly UnitDefinition<TimeUnit>[] = [
  {unit: "ns", label: "纳秒", symbol: "ns", scale: 1e-9},
  {unit: "us", label: "微秒", symbol: "µs", scale: 1e-6},
  {unit: "ms", label: "毫秒", symbol: "ms", scale: 1e-3},
  {unit: "s", label: "秒", symbol: "s", scale: 1},
];

export const TAU_MULTIPLES: readonly number[] = [1, 2, 3, 4, 5];

function assertPositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须大于 0。`);
  return value;
}

function assertNonNegative(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label}必须是大于或等于 0 的有限数。`);
  return value;
}

function finiteResult(value: number, message: string): number {
  if (!Number.isFinite(value)) throw new Error(message);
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

export function timeToSeconds(value: number, unit: TimeUnit): number {
  return assertNonNegative(value, "经过时间") * scaleOf(TIME_UNITS, unit, "时间");
}

export function timeConstantSeconds(resistanceOhms: number, capacitanceFarads: number): number {
  const resistance = assertPositive(resistanceOhms, "电阻");
  const capacitance = assertPositive(capacitanceFarads, "电容");
  return finiteResult(resistance * capacitance, "时间常数超出可计算范围。");
}

export function cutoffFrequencyHz(resistanceOhms: number, capacitanceFarads: number): number {
  const tau = timeConstantSeconds(resistanceOhms, capacitanceFarads);
  return finiteResult(1 / (2 * Math.PI * tau), "截止频率超出可计算范围。");
}

export function riseTimeSeconds(tau: number): number {
  const timeConstant = assertPositive(tau, "时间常数");
  return finiteResult(timeConstant * Math.log(9), "上升时间超出可计算范围。");
}

export function settleTimeSeconds(tau: number): number {
  const timeConstant = assertPositive(tau, "时间常数");
  return finiteResult(timeConstant * 5, "稳定时间超出可计算范围。");
}

/** 充电电压：V(t) = Vs·(1 − e^(−t/τ))。 */
export function chargeVoltage(supplyVoltage: number, timeSec: number, tau: number): number {
  const supply = assertPositive(supplyVoltage, "电源电压");
  const time = assertNonNegative(timeSec, "经过时间");
  const timeConstant = assertPositive(tau, "时间常数");
  return finiteResult(supply * (1 - Math.exp(-time / timeConstant)), "电压超出可计算范围。");
}

/** 放电电压：V(t) = V0·e^(−t/τ)。 */
export function dischargeVoltage(initialVoltage: number, timeSec: number, tau: number): number {
  const initial = assertPositive(initialVoltage, "初始电压");
  const time = assertNonNegative(timeSec, "经过时间");
  const timeConstant = assertPositive(tau, "时间常数");
  return finiteResult(initial * Math.exp(-time / timeConstant), "电压超出可计算范围。");
}

/** 充电到目标电压所需时间：t = −τ·ln(1 − Vt/Vs)，要求 0 ≤ Vt < Vs。 */
export function chargeTimeToVoltage(supplyVoltage: number, targetVoltage: number, tau: number): number {
  const supply = assertPositive(supplyVoltage, "电源电压");
  const timeConstant = assertPositive(tau, "时间常数");
  if (!Number.isFinite(targetVoltage)) throw new Error("目标电压无效。");
  if (targetVoltage < 0) throw new Error("目标电压不能为负数。");
  if (targetVoltage >= supply) throw new Error("目标电压必须小于电源电压，否则需要无限长时间。");
  if (targetVoltage === 0) return 0;
  return finiteResult(-timeConstant * Math.log(1 - targetVoltage / supply), "时间超出可计算范围。");
}

/** 放电到目标电压所需时间：t = −τ·ln(Vt/V0)，要求 0 < Vt ≤ V0。 */
export function dischargeTimeToVoltage(initialVoltage: number, targetVoltage: number, tau: number): number {
  const initial = assertPositive(initialVoltage, "初始电压");
  const timeConstant = assertPositive(tau, "时间常数");
  if (!Number.isFinite(targetVoltage)) throw new Error("目标电压无效。");
  if (targetVoltage <= 0) throw new Error("目标电压必须大于 0，否则需要无限长时间。");
  if (targetVoltage > initial) throw new Error("目标电压不能高于初始电压。");
  if (targetVoltage === initial) return 0;
  return finiteResult(-timeConstant * Math.log(targetVoltage / initial), "时间超出可计算范围。");
}

/** 经过 multiples 个 τ 后的充电进度（0～1）。 */
export function chargeProgress(multiples: number): number {
  const count = assertPositive(multiples, "τ 倍数");
  return 1 - Math.exp(-count);
}

/** 经过 multiples 个 τ 后的放电剩余比例（0～1）。 */
export function dischargeProgress(multiples: number): number {
  const count = assertPositive(multiples, "τ 倍数");
  return Math.exp(-count);
}

// ── 展示格式化：按工程前缀自动切换单位 ───────────────────────────────────────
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
  if (seconds === 0) return "0 s";
  if (seconds >= 1) return `${formatSignificant(seconds, 5)} s`;
  if (seconds >= 1e-3) return `${formatSignificant(seconds / 1e-3, 5)} ms`;
  if (seconds >= 1e-6) return `${formatSignificant(seconds / 1e-6, 5)} µs`;
  if (seconds >= 1e-9) return `${formatSignificant(seconds / 1e-9, 5)} ns`;
  return `${formatSignificant(seconds / 1e-12, 5)} ps`;
}

export function formatFrequency(hz: number): string {
  if (hz >= 1e9) return `${formatSignificant(hz / 1e9, 5)} GHz`;
  if (hz >= 1e6) return `${formatSignificant(hz / 1e6, 5)} MHz`;
  if (hz >= 1e3) return `${formatSignificant(hz / 1e3, 5)} kHz`;
  return `${formatSignificant(hz, 5)} Hz`;
}

export function formatVoltage(volts: number): string {
  return `${formatSignificant(volts, 5)} V`;
}

export function formatPercent(ratio: number): string {
  return `${formatSignificant(ratio * 100, 5)}%`;
}
