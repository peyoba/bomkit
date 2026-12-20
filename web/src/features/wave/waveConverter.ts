/**
 * 波长与频率换算核心，独立于 React、BOM、store、Worker 与网络。
 *
 * 真空中 λ = c / f、f = c / λ，c = 299792458 m/s（精确值）；
 * 介质中 λ = v / f，v = c × VF。周期 T = 1 / f。
 */
import { formatSignificant } from "../../lib/measure";

export const SPEED_OF_LIGHT_MPS = 299792458;

export type FrequencyUnit = "hz" | "khz" | "mhz" | "ghz" | "thz";
export type WavelengthUnit = "km" | "m" | "cm" | "mm" | "um" | "nm";
export type Medium = "vacuum" | "coax" | "microstrip" | "custom";

export interface UnitDefinition<U extends string> {
  unit: U;
  label: string;
  symbol: string;
  scale: number;
}

export interface MediumDefinition {
  medium: Medium;
  label: string;
  /** null 表示自定义波速，需由用户输入 m/s。 */
  velocityFactor: number | null;
}

export const FREQUENCY_UNITS: readonly UnitDefinition<FrequencyUnit>[] = [
  {unit: "hz", label: "赫兹", symbol: "Hz", scale: 1},
  {unit: "khz", label: "千赫兹", symbol: "kHz", scale: 1e3},
  {unit: "mhz", label: "兆赫兹", symbol: "MHz", scale: 1e6},
  {unit: "ghz", label: "吉赫兹", symbol: "GHz", scale: 1e9},
  {unit: "thz", label: "太赫兹", symbol: "THz", scale: 1e12},
];

export const WAVELENGTH_UNITS: readonly UnitDefinition<WavelengthUnit>[] = [
  {unit: "km", label: "千米", symbol: "km", scale: 1e3},
  {unit: "m", label: "米", symbol: "m", scale: 1},
  {unit: "cm", label: "厘米", symbol: "cm", scale: 1e-2},
  {unit: "mm", label: "毫米", symbol: "mm", scale: 1e-3},
  {unit: "um", label: "微米", symbol: "µm", scale: 1e-6},
  {unit: "nm", label: "纳米", symbol: "nm", scale: 1e-9},
];

export const MEDIA: readonly MediumDefinition[] = [
  {medium: "vacuum", label: "真空 / 空气（c）", velocityFactor: 1},
  {medium: "coax", label: "同轴电缆（VF 0.66）", velocityFactor: 0.66},
  {medium: "microstrip", label: "微带线 / PCB（VF 0.50）", velocityFactor: 0.5},
  {medium: "custom", label: "自定义波速", velocityFactor: null},
];

/** 常用真空参考频率（Hz），供页面速查表使用。 */
export const REFERENCE_FREQUENCIES_HZ: readonly number[] = [1e6, 10e6, 100e6, 1e9, 2.4e9, 5.8e9, 10e9];

function assertPositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须大于 0。`);
  return value;
}

function finiteResult(value: number, message: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(message);
  return value;
}

function scaleOf<U extends string>(units: readonly UnitDefinition<U>[], unit: U, label: string): number {
  const found = units.find(definition => definition.unit === unit);
  if (!found) throw new Error(`未知${label}单位。`);
  return found.scale;
}

export function frequencyToHertz(value: number, unit: FrequencyUnit): number {
  const frequency = assertPositive(value, "频率");
  const scale = scaleOf(FREQUENCY_UNITS, unit, "频率");
  return finiteResult(frequency * scale, "频率超出可计算范围。");
}

export function hertzToFrequency(hz: number, unit: FrequencyUnit): number {
  const frequency = assertPositive(hz, "频率");
  const scale = scaleOf(FREQUENCY_UNITS, unit, "频率");
  return finiteResult(frequency / scale, "频率超出可计算范围。");
}

export function wavelengthToMeters(value: number, unit: WavelengthUnit): number {
  const wavelength = assertPositive(value, "波长");
  const scale = scaleOf(WAVELENGTH_UNITS, unit, "波长");
  return finiteResult(wavelength * scale, "波长超出可计算范围。");
}

export function metersToWavelength(meters: number, unit: WavelengthUnit): number {
  const wavelength = assertPositive(meters, "波长");
  const scale = scaleOf(WAVELENGTH_UNITS, unit, "波长");
  return finiteResult(wavelength / scale, "波长超出可计算范围。");
}

/** 由介质或自定义波速得到波速（m/s）。 */
export function waveSpeedMps(medium: Medium, customSpeedMps?: number): number {
  const found = MEDIA.find(definition => definition.medium === medium);
  if (!found) throw new Error("未知传播介质。");
  if (found.velocityFactor === null) {
    if (customSpeedMps === undefined) throw new Error("自定义波速必须是大于 0 的有限数。");
    return assertPositive(customSpeedMps, "自定义波速");
  }
  return finiteResult(SPEED_OF_LIGHT_MPS * found.velocityFactor, "波速超出可计算范围。");
}

/** 相对真空光速的速度因子 VF = v / c。 */
export function velocityFactor(speedMps: number): number {
  const speed = assertPositive(speedMps, "波速");
  return finiteResult(speed / SPEED_OF_LIGHT_MPS, "速度因子超出可计算范围。");
}

/** λ = v / f。 */
export function wavelengthFromFrequency(frequencyHz: number, speedMps: number): number {
  const frequency = assertPositive(frequencyHz, "频率");
  const speed = assertPositive(speedMps, "波速");
  return finiteResult(speed / frequency, "波长超出可计算范围。");
}

/** f = v / λ。 */
export function frequencyFromWavelength(wavelengthMeters: number, speedMps: number): number {
  const wavelength = assertPositive(wavelengthMeters, "波长");
  const speed = assertPositive(speedMps, "波速");
  return finiteResult(speed / wavelength, "频率超出可计算范围。");
}

/** 周期 T = 1 / f。 */
export function periodSeconds(frequencyHz: number): number {
  const frequency = assertPositive(frequencyHz, "频率");
  return finiteResult(1 / frequency, "周期超出可计算范围。");
}

// ── 展示格式化：按工程前缀自动切换单位 ───────────────────────────────────────
export function formatFrequency(hz: number): string {
  if (hz >= 1e12) return `${formatSignificant(hz / 1e12, 5)} THz`;
  if (hz >= 1e9) return `${formatSignificant(hz / 1e9, 5)} GHz`;
  if (hz >= 1e6) return `${formatSignificant(hz / 1e6, 5)} MHz`;
  if (hz >= 1e3) return `${formatSignificant(hz / 1e3, 5)} kHz`;
  return `${formatSignificant(hz, 5)} Hz`;
}

export function formatWavelength(meters: number): string {
  if (meters >= 1e3) return `${formatSignificant(meters / 1e3, 5)} km`;
  if (meters >= 1) return `${formatSignificant(meters, 5)} m`;
  if (meters >= 1e-3) return `${formatSignificant(meters / 1e-3, 5)} mm`;
  if (meters >= 1e-6) return `${formatSignificant(meters / 1e-6, 5)} µm`;
  return `${formatSignificant(meters / 1e-9, 5)} nm`;
}

export function formatPeriod(seconds: number): string {
  if (seconds >= 1) return `${formatSignificant(seconds, 5)} s`;
  if (seconds >= 1e-3) return `${formatSignificant(seconds / 1e-3, 5)} ms`;
  if (seconds >= 1e-6) return `${formatSignificant(seconds / 1e-6, 5)} µs`;
  if (seconds >= 1e-9) return `${formatSignificant(seconds / 1e-9, 5)} ns`;
  if (seconds >= 1e-12) return `${formatSignificant(seconds / 1e-12, 5)} ps`;
  return `${formatSignificant(seconds / 1e-15, 5)} fs`;
}

export function formatSpeed(speedMps: number): string {
  return `${formatSignificant(speedMps, 9)} m/s`;
}

export function formatVelocityFactor(speedMps: number): string {
  return `VF ${formatSignificant(velocityFactor(speedMps), 4)}`;
}
