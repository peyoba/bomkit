/**
 * 趋肤深度计算核心，独立于 React、BOM、store、Worker 与网络。
 *
 * δ = sqrt(ρ / (π · f · μ0 · μr))，其中 μ0 = 4π×10^-7 H/m。
 * 铜 20 °C 电阻率 ρ = 1.724e-8 Ω·m（σ ≈ 58.0 MS/m）。
 * 理想均匀导体模型，未计表面粗糙度、温度漂移、磁导率非线性与镀层。
 */
import { formatSignificant } from "../../lib/measure";

export const MU0 = 4 * Math.PI * 1e-7;

export type FrequencyUnit = "hz" | "khz" | "mhz" | "ghz" | "thz";
export type Material = "copper" | "aluminum" | "gold" | "silver" | "custom";

export interface FrequencyUnitDefinition {
  unit: FrequencyUnit;
  label: string;
  symbol: string;
  scale: number;
}

export interface MaterialDefinition {
  material: Material;
  label: string;
  /** null 表示自定义电阻率。 */
  resistivityOhmM: number | null;
}

export const FREQUENCY_UNITS: readonly FrequencyUnitDefinition[] = [
  {unit: "hz", label: "赫兹", symbol: "Hz", scale: 1},
  {unit: "khz", label: "千赫兹", symbol: "kHz", scale: 1e3},
  {unit: "mhz", label: "兆赫兹", symbol: "MHz", scale: 1e6},
  {unit: "ghz", label: "吉赫兹", symbol: "GHz", scale: 1e9},
  {unit: "thz", label: "太赫兹", symbol: "THz", scale: 1e12},
];

export const MATERIALS: readonly MaterialDefinition[] = [
  {material: "copper", label: "铜（1.724e-8 Ω·m）", resistivityOhmM: 1.724e-8},
  {material: "aluminum", label: "铝（2.65e-8 Ω·m）", resistivityOhmM: 2.65e-8},
  {material: "gold", label: "金（2.44e-8 Ω·m）", resistivityOhmM: 2.44e-8},
  {material: "silver", label: "银（1.59e-8 Ω·m）", resistivityOhmM: 1.59e-8},
  {material: "custom", label: "自定义电阻率", resistivityOhmM: null},
];

export const REFERENCE_FREQUENCIES_HZ: readonly number[] = [50, 1e3, 10e3, 100e3, 1e6, 10e6, 100e6, 1e9];

function assertPositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须大于 0。`);
  return value;
}

function checked(value: number, message: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(message);
  return value;
}

export function frequencyToHertz(value: number, unit: FrequencyUnit): number {
  const frequency = assertPositive(value, "频率");
  const found = FREQUENCY_UNITS.find(definition => definition.unit === unit);
  if (!found) throw new Error("未知频率单位。");
  return checked(frequency * found.scale, "频率超出可计算范围。");
}

export function hertzToFrequency(hz: number, unit: FrequencyUnit): number {
  const frequency = assertPositive(hz, "频率");
  const found = FREQUENCY_UNITS.find(definition => definition.unit === unit);
  if (!found) throw new Error("未知频率单位。");
  return checked(frequency / found.scale, "频率超出可计算范围。");
}

/** 由材料预设或自定义电阻率得到电阻率（Ω·m）。 */
export function resolveResistivity(material: Material, customResistivityOhmM?: number): number {
  const found = MATERIALS.find(definition => definition.material === material);
  if (!found) throw new Error("未知材料。");
  if (found.resistivityOhmM === null) {
    if (customResistivityOhmM === undefined) throw new Error("自定义电阻率必须是大于 0 的有限数。");
    return assertPositive(customResistivityOhmM, "自定义电阻率");
  }
  return found.resistivityOhmM;
}

/** 电导率 σ = 1 / ρ（S/m）。 */
export function conductivitySiemensPerMeter(resistivityOhmM: number): number {
  const resistivity = assertPositive(resistivityOhmM, "电阻率");
  return checked(1 / resistivity, "电导率超出可计算范围。");
}

/** 趋肤深度 δ（m）：sqrt(ρ / (π f μ0 μr))。 */
export function skinDepthMeters(frequencyHz: number, resistivityOhmM: number, relativePermeability = 1): number {
  const frequency = assertPositive(frequencyHz, "频率");
  const resistivity = assertPositive(resistivityOhmM, "电阻率");
  const permeability = assertPositive(relativePermeability, "相对磁导率");
  return checked(Math.sqrt(resistivity / (Math.PI * frequency * MU0 * permeability)), "趋肤深度超出可计算范围。");
}

// ── 展示格式化 ───────────────────────────────────────────────────────────────
export function formatFrequency(hz: number): string {
  if (hz >= 1e12) return `${formatSignificant(hz / 1e12, 5)} THz`;
  if (hz >= 1e9) return `${formatSignificant(hz / 1e9, 5)} GHz`;
  if (hz >= 1e6) return `${formatSignificant(hz / 1e6, 5)} MHz`;
  if (hz >= 1e3) return `${formatSignificant(hz / 1e3, 5)} kHz`;
  return `${formatSignificant(hz, 5)} Hz`;
}

export function formatSkinDepth(meters: number): string {
  if (meters >= 1e3) return `${formatSignificant(meters / 1e3, 5)} km`;
  if (meters >= 1) return `${formatSignificant(meters, 5)} m`;
  if (meters >= 1e-3) return `${formatSignificant(meters / 1e-3, 5)} mm`;
  if (meters >= 1e-6) return `${formatSignificant(meters / 1e-6, 5)} µm`;
  return `${formatSignificant(meters / 1e-9, 5)} nm`;
}

export function formatResistivity(ohmM: number): string {
  return `${formatSignificant(ohmM, 5)} Ω·m`;
}

export function formatConductivity(sPerM: number): string {
  return `${formatSignificant(sPerM / 1e6, 5)} MS/m`;
}

export function formatPermeability(relativePermeability: number): string {
  return formatSignificant(relativePermeability, 5);
}
