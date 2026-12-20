/**
 * PCB 过孔载流估算核心，独立于 React、BOM、store、Worker 与网络。
 *
 * 采用 IPC-2221 经验式 I = k · ΔT^0.44 · A^0.725 套用过孔孔壁铜截面积
 * （A 为单孔孔壁铜截面积，mil²；k = 0.048 外层 / 0.024 内层）。
 * 孔壁铜截面积按成品孔内径 D 与镀铜厚度 t 的圆环计算：A = π · t · (D + t)。
 * 过孔直流电阻 R = ρL/A，ρ = 1.724e-8 Ω·m（20 °C 铜），L 为过孔长度。
 *
 * 注意：IPC-2221 并未单独规定过孔载流公式，本工具为保守的截面类比估算；
 * 未计焊盘/铺铜散热、脉冲/熔断、热循环、电迁移与孔壁空洞。
 */
import { formatSignificant } from "../../lib/measure";

export const MM_PER_MIL = 0.0254;
export const UM_PER_MIL = 25.4;
export const COPPER_RESISTIVITY_OHM_M = 1.724e-8;

export type ViaModel = "internal" | "external";
export type ViaMode = "forward" | "reverse";
export type LengthUnit = "mm" | "mil";
export type PlatingUnit = "um" | "mil";

export interface ViaModelDefinition {
  model: ViaModel;
  label: string;
  k: number;
}

export const VIA_MODELS: readonly ViaModelDefinition[] = [
  {model: "internal", label: "内层（k = 0.024，保守）", k: 0.024},
  {model: "external", label: "外层（k = 0.048）", k: 0.048},
];

export const VIA_MODES: readonly {value: ViaMode; label: string}[] = [
  {value: "forward", label: "正向：温升 → 最大载流"},
  {value: "reverse", label: "反向：电流 → 预计温升"},
];

const MODEL_K: Record<ViaModel, number> = {internal: 0.024, external: 0.048};
const TEMP_EXPONENT = 0.44;
const AREA_EXPONENT = 0.725;

function assertPositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须大于 0。`);
  return value;
}

function assertCount(count: number): number {
  if (!Number.isSafeInteger(count) || count < 1) throw new Error("过孔数量必须是大于或等于 1 的整数。");
  return count;
}

function assertModel(model: ViaModel): number {
  const k = MODEL_K[model];
  if (k === undefined) throw new Error("未知的过孔计算模型。");
  return k;
}

function checked(value: number, message: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(message);
  return value;
}

export function lengthToMils(value: number, unit: LengthUnit): number {
  const length = assertPositive(value, "尺寸");
  if (unit === "mm") return checked(length / MM_PER_MIL, "尺寸超出可计算范围。");
  if (unit === "mil") return length;
  throw new Error("未知长度单位。");
}

export function platingToMils(value: number, unit: PlatingUnit): number {
  const thickness = assertPositive(value, "镀铜厚度");
  if (unit === "um") return checked(thickness / UM_PER_MIL, "镀铜厚度超出可计算范围。");
  if (unit === "mil") return thickness;
  throw new Error("未知镀铜单位。");
}

export function mmFromMils(mils: number): number {
  return assertPositive(mils, "尺寸") * MM_PER_MIL;
}

export function umFromMils(mils: number): number {
  return assertPositive(mils, "尺寸") * UM_PER_MIL;
}

/** 单孔孔壁铜截面积（mil²）：π · t · (D + t)，D 为成品孔内径，t 为镀铜厚度。 */
export function viaBarrelAreaMil2(holeDiameterMils: number, platingThicknessMils: number): number {
  const diameter = assertPositive(holeDiameterMils, "成品孔径");
  const plating = assertPositive(platingThicknessMils, "镀铜厚度");
  return checked(Math.PI * plating * (diameter + plating), "过孔截面积超出可计算范围。");
}

export function viaAreaMm2(areaMil2: number): number {
  const area = assertPositive(areaMil2, "过孔截面积");
  return checked(area * MM_PER_MIL ** 2, "过孔截面积超出可计算范围。");
}

/** IPC-2221 过孔截面估算最大载流（单孔，A）。 */
export function viaCurrentA(areaMil2: number, deltaTC: number, model: ViaModel): number {
  const area = assertPositive(areaMil2, "过孔截面积");
  const rise = assertPositive(deltaTC, "允许温升");
  const k = assertModel(model);
  return checked(k * rise ** TEMP_EXPONENT * area ** AREA_EXPONENT, "过孔载流超出可计算范围。");
}

/** IPC-2221 逆运算：单孔电流 → 预计温升（°C）。 */
export function viaDeltaTC(areaMil2: number, currentA: number, model: ViaModel): number {
  const area = assertPositive(areaMil2, "过孔截面积");
  const current = assertPositive(currentA, "电流");
  const k = assertModel(model);
  return checked((current / (k * area ** AREA_EXPONENT)) ** (1 / TEMP_EXPONENT), "温升超出可计算范围。");
}

/** 单孔直流电阻（Ω）：ρ · L / A，20 °C 铜。 */
export function viaResistanceOhms(areaMil2: number, lengthMils: number): number {
  const area = assertPositive(areaMil2, "过孔截面积");
  const length = assertPositive(lengthMils, "过孔长度");
  const areaM2 = area * (MM_PER_MIL * 1e-3) ** 2;
  const lengthM = length * MM_PER_MIL * 1e-3;
  return checked(COPPER_RESISTIVITY_OHM_M * lengthM / areaM2, "过孔电阻超出可计算范围。");
}

export interface ViaGeometry {
  holeDiameterMils: number;
  platingMils: number;
  lengthMils: number;
  count: number;
  model: ViaModel;
}

export interface ViaResult {
  areaMil2: number;
  areaMm2: number;
  singleResistanceOhms: number;
  totalResistanceOhms: number;
  currentPerViaA: number;
  totalCurrentA: number;
  deltaTC: number;
  currentDensityAmm2: number;
  voltageDropV: number;
  powerW: number;
}

function buildResult(geometry: ViaGeometry, currentPerViaA: number, totalCurrentA: number, deltaTC: number): ViaResult {
  const areaMil2 = viaBarrelAreaMil2(geometry.holeDiameterMils, geometry.platingMils);
  const areaMm2 = viaAreaMm2(areaMil2);
  const singleResistanceOhms = viaResistanceOhms(areaMil2, geometry.lengthMils);
  const totalResistanceOhms = checked(singleResistanceOhms / geometry.count, "过孔电阻超出可计算范围。");
  const voltageDropV = checked(totalCurrentA * totalResistanceOhms, "压降超出可计算范围。");
  const powerW = checked(totalCurrentA ** 2 * totalResistanceOhms, "功耗超出可计算范围。");
  return {
    areaMil2,
    areaMm2,
    singleResistanceOhms,
    totalResistanceOhms,
    currentPerViaA,
    totalCurrentA,
    deltaTC,
    currentDensityAmm2: checked(currentPerViaA / areaMm2, "电流密度超出可计算范围。"),
    voltageDropV,
    powerW,
  };
}

/** 正向：允许温升 → 单孔/总最大载流、电阻、压降与功耗。 */
export function forwardViaResult(geometry: ViaGeometry & {deltaTC: number}): ViaResult {
  assertCount(geometry.count);
  assertModel(geometry.model);
  const rise = assertPositive(geometry.deltaTC, "允许温升");
  const areaMil2 = viaBarrelAreaMil2(geometry.holeDiameterMils, geometry.platingMils);
  const currentPerViaA = viaCurrentA(areaMil2, rise, geometry.model);
  const totalCurrentA = checked(currentPerViaA * geometry.count, "总载流超出可计算范围。");
  return buildResult(geometry, currentPerViaA, totalCurrentA, rise);
}

/** 反向：总电流 → 单孔电流、预计温升、电阻、压降与功耗。 */
export function reverseViaResult(geometry: ViaGeometry & {currentA: number}): ViaResult {
  assertCount(geometry.count);
  assertModel(geometry.model);
  const totalCurrentA = assertPositive(geometry.currentA, "总电流");
  const areaMil2 = viaBarrelAreaMil2(geometry.holeDiameterMils, geometry.platingMils);
  const currentPerViaA = checked(totalCurrentA / geometry.count, "单孔电流超出可计算范围。");
  const deltaTC = viaDeltaTC(areaMil2, currentPerViaA, geometry.model);
  return buildResult(geometry, currentPerViaA, totalCurrentA, deltaTC);
}

// ── 展示格式化 ───────────────────────────────────────────────────────────────
export function formatArea(areaMil2: number): string {
  const mm2 = areaMil2 * MM_PER_MIL ** 2;
  return `${formatSignificant(areaMil2, 5)} mil²（${formatSignificant(mm2, 5)} mm²）`;
}

export function formatCurrentA(amps: number): string {
  return `${formatSignificant(amps, 5)} A`;
}

export function formatResistance(ohms: number): string {
  return `${formatSignificant(ohms * 1e3, 5)} mΩ`;
}

export function formatVoltage(volts: number): string {
  return `${formatSignificant(volts * 1e3, 5)} mV`;
}

export function formatPower(watts: number): string {
  return `${formatSignificant(watts * 1e3, 5)} mW`;
}

export function formatDeltaTC(deltaTC: number): string {
  return `${formatSignificant(deltaTC, 5)} °C`;
}

export function formatCurrentDensity(aPerMm2: number): string {
  return `${formatSignificant(aPerMm2, 5)} A/mm²`;
}

export function formatHoleDiameter(mm: number): string {
  return `${formatSignificant(mm, 4)} mm`;
}

export function formatPlating(um: number): string {
  return `${formatSignificant(um, 4)} µm`;
}

export function formatLength(mm: number): string {
  return `${formatSignificant(mm, 4)} mm`;
}
