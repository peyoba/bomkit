/**
 * PCB 走线载流/温升估算核心，独立于 React、BOM、store、Worker 与网络。
 *
 * IPC-2221：I = k · ΔT^0.44 · A^0.725，A 为截面积（mil²），k = 0.048（外层）/ 0.024（内层）。
 * IPC-2152：采用 Brooks & Adam（2015，Table 3-1）对 IPC-2152 数据的闭合拟合
 *           ΔT = K · I^a · W^b · Th^c（W、Th 单位 mil，I 单位 A，ΔT 单位 °C）；
 *           外层所有铜厚共用一组系数，内层按最接近的标称铜厚档位选择系数。
 *           参考公开实现：KiCad pcb_calculator / track_width_calculations（同样是该拟合）。
 *
 * 两种标准是独立模型，结果不同属正常现象；都未覆盖脉冲/熔断、敷铜散热、过孔、邻近走线与高频效应。
 */

export type TraceLayer = "external" | "internal";
export type TraceStandard = "ipc2221" | "ipc2152";
export type CopperWeightOz = 0.5 | 1 | 2 | 3;

export const MM_PER_MIL = 0.0254;

export interface CopperWeightDefinition {
  oz: CopperWeightOz;
  micrometers: number;
  mils: number;
  label: string;
}

export const COPPER_WEIGHTS: readonly CopperWeightDefinition[] = [
  {oz: 0.5, micrometers: 17.5, mils: 0.689, label: "0.5 oz（17.5 µm）"},
  {oz: 1, micrometers: 35, mils: 1.378, label: "1 oz（35 µm）"},
  {oz: 2, micrometers: 70, mils: 2.756, label: "2 oz（70 µm）"},
  {oz: 3, micrometers: 105, mils: 4.134, label: "3 oz（105 µm）"},
];

export const TRACE_LAYERS: readonly {value: TraceLayer; label: string}[] = [
  {value: "external", label: "外层（暴露于空气）"},
  {value: "internal", label: "内层（层压内）"},
];

export const STANDARD_LABELS: Record<TraceStandard, string> = {
  ipc2221: "IPC-2221",
  ipc2152: "IPC-2152 · Brooks & Adam 拟合",
};

export function copperWeightDefinition(oz: CopperWeightOz): CopperWeightDefinition {
  const found = COPPER_WEIGHTS.find(definition => definition.oz === oz);
  if (!found) throw new Error("未知的铜厚档位。");
  return found;
}

function assertPositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须大于 0。`);
  return value;
}

function assertLayer(layer: TraceLayer): void {
  if (layer !== "external" && layer !== "internal") throw new Error("未知的走线层别。");
}

// ── IPC-2221 ────────────────────────────────────────────────────────────────
const IPC2221_K: Record<TraceLayer, number> = {external: 0.048, internal: 0.024};
const IPC2221_TEMP_EXPONENT = 0.44;
const IPC2221_AREA_EXPONENT = 0.725;

export function ipc2221WidthMils(options: {
  currentA: number; deltaTC: number; thicknessMils: number; layer: TraceLayer;
}): number {
  const currentA = assertPositive(options.currentA, "电流");
  const deltaTC = assertPositive(options.deltaTC, "允许温升");
  const thicknessMils = assertPositive(options.thicknessMils, "铜厚");
  assertLayer(options.layer);
  const areaMil2 = (currentA / (IPC2221_K[options.layer] * deltaTC ** IPC2221_TEMP_EXPONENT)) ** (1 / IPC2221_AREA_EXPONENT);
  return areaMil2 / thicknessMils;
}

export function ipc2221CurrentA(options: {
  widthMils: number; thicknessMils: number; deltaTC: number; layer: TraceLayer;
}): number {
  const widthMils = assertPositive(options.widthMils, "线宽");
  const thicknessMils = assertPositive(options.thicknessMils, "铜厚");
  const deltaTC = assertPositive(options.deltaTC, "允许温升");
  assertLayer(options.layer);
  const areaMil2 = widthMils * thicknessMils;
  return IPC2221_K[options.layer] * deltaTC ** IPC2221_TEMP_EXPONENT * areaMil2 ** IPC2221_AREA_EXPONENT;
}

export function ipc2221DeltaTC(options: {
  widthMils: number; thicknessMils: number; currentA: number; layer: TraceLayer;
}): number {
  const widthMils = assertPositive(options.widthMils, "线宽");
  const thicknessMils = assertPositive(options.thicknessMils, "铜厚");
  const currentA = assertPositive(options.currentA, "电流");
  assertLayer(options.layer);
  const areaMil2 = widthMils * thicknessMils;
  return (currentA / (IPC2221_K[options.layer] * areaMil2 ** IPC2221_AREA_EXPONENT)) ** (1 / IPC2221_TEMP_EXPONENT);
}

// ── IPC-2152（Brooks & Adam 拟合） ───────────────────────────────────────────
interface BrooksAdamCoefficients {
  k: number;
  a: number;
  b: number;
  c: number;
}

const IPC2152_EXTERNAL: BrooksAdamCoefficients = {k: 215.3, a: 2, b: -1.15, c: -1};
const IPC2152_INTERNAL: Record<CopperWeightOz, BrooksAdamCoefficients> = {
  0.5: {k: 120, a: 2, b: -1.10, c: -1.52},
  1: {k: 200, a: 1.9, b: -1.10, c: -1.52},
  2: {k: 300, a: 2, b: -1.15, c: -1.52},
  3: {k: 262.5, a: 1.9, b: -1.15, c: -1.52},
};

function ipc2152Coefficients(layer: TraceLayer, thicknessMils: number): BrooksAdamCoefficients {
  if (layer === "external") return IPC2152_EXTERNAL;
  const [halfOz, oneOz, twoOz, threeOz] = COPPER_WEIGHTS.map(definition => definition.mils);
  if (thicknessMils < (halfOz + oneOz) / 2) return IPC2152_INTERNAL[0.5];
  if (thicknessMils < (oneOz + twoOz) / 2) return IPC2152_INTERNAL[1];
  if (thicknessMils < (twoOz + threeOz) / 2) return IPC2152_INTERNAL[2];
  return IPC2152_INTERNAL[3];
}

export function ipc2152WidthMils(options: {
  currentA: number; deltaTC: number; thicknessMils: number; layer: TraceLayer;
}): number {
  const currentA = assertPositive(options.currentA, "电流");
  const deltaTC = assertPositive(options.deltaTC, "允许温升");
  const thicknessMils = assertPositive(options.thicknessMils, "铜厚");
  assertLayer(options.layer);
  const coefficients = ipc2152Coefficients(options.layer, thicknessMils);
  const denominator = coefficients.k * currentA ** coefficients.a * thicknessMils ** coefficients.c;
  return (deltaTC / denominator) ** (1 / coefficients.b);
}

export function ipc2152CurrentA(options: {
  widthMils: number; thicknessMils: number; deltaTC: number; layer: TraceLayer;
}): number {
  const widthMils = assertPositive(options.widthMils, "线宽");
  const thicknessMils = assertPositive(options.thicknessMils, "铜厚");
  const deltaTC = assertPositive(options.deltaTC, "允许温升");
  assertLayer(options.layer);
  const coefficients = ipc2152Coefficients(options.layer, thicknessMils);
  const denominator = coefficients.k * widthMils ** coefficients.b * thicknessMils ** coefficients.c;
  return (deltaTC / denominator) ** (1 / coefficients.a);
}

export function ipc2152DeltaTC(options: {
  widthMils: number; thicknessMils: number; currentA: number; layer: TraceLayer;
}): number {
  const widthMils = assertPositive(options.widthMils, "线宽");
  const thicknessMils = assertPositive(options.thicknessMils, "铜厚");
  const currentA = assertPositive(options.currentA, "电流");
  assertLayer(options.layer);
  const coefficients = ipc2152Coefficients(options.layer, thicknessMils);
  return coefficients.k * currentA ** coefficients.a * widthMils ** coefficients.b * thicknessMils ** coefficients.c;
}

// ── 统一结果：每个标准一行 ───────────────────────────────────────────────────
export interface TraceResult {
  standard: TraceStandard;
  label: string;
  widthMils: number;
  widthMm: number;
  thicknessMils: number;
  areaMil2: number;
  areaMm2: number;
  currentA: number;
  deltaTC: number;
  currentDensityAmm2: number;
}

function resultFor(
  standard: TraceStandard,
  widthMils: number,
  thicknessMils: number,
  currentA: number,
  deltaTC: number,
): TraceResult {
  const areaMil2 = widthMils * thicknessMils;
  const areaMm2 = areaMil2 * MM_PER_MIL ** 2;
  return {
    standard,
    label: STANDARD_LABELS[standard],
    widthMils,
    widthMm: widthMils * MM_PER_MIL,
    thicknessMils,
    areaMil2,
    areaMm2,
    currentA,
    deltaTC,
    currentDensityAmm2: currentA / areaMm2,
  };
}

export interface TraceForwardOptions {
  currentA: number;
  deltaTC: number;
  thicknessMils: number;
  layer: TraceLayer;
}

/** 电流 + 允许温升 → 两种标准各自的最小线宽。 */
export function minimumWidthResults(options: TraceForwardOptions): TraceResult[] {
  const {currentA, deltaTC, thicknessMils, layer} = options;
  assertPositive(currentA, "电流");
  assertPositive(deltaTC, "允许温升");
  assertPositive(thicknessMils, "铜厚");
  assertLayer(layer);
  return (["ipc2221", "ipc2152"] as const).map(standard => {
    const widthMils = standard === "ipc2221"
      ? ipc2221WidthMils(options)
      : ipc2152WidthMils(options);
    return resultFor(standard, widthMils, thicknessMils, currentA, deltaTC);
  });
}

/** 线宽 + 允许温升 → 两种标准各自的最大载流。 */
export function maximumCurrentResults(options: {
  widthMils: number; deltaTC: number; thicknessMils: number; layer: TraceLayer;
}): TraceResult[] {
  const {widthMils, deltaTC, thicknessMils, layer} = options;
  assertPositive(widthMils, "线宽");
  assertPositive(deltaTC, "允许温升");
  assertPositive(thicknessMils, "铜厚");
  assertLayer(layer);
  return (["ipc2221", "ipc2152"] as const).map(standard => {
    const currentA = standard === "ipc2221"
      ? ipc2221CurrentA(options)
      : ipc2152CurrentA(options);
    return resultFor(standard, widthMils, thicknessMils, currentA, deltaTC);
  });
}

/** 线宽 + 电流 → 两种标准各自的预计温升。 */
export function temperatureRiseResults(options: {
  widthMils: number; currentA: number; thicknessMils: number; layer: TraceLayer;
}): TraceResult[] {
  const {widthMils, currentA, thicknessMils, layer} = options;
  assertPositive(widthMils, "线宽");
  assertPositive(currentA, "电流");
  assertPositive(thicknessMils, "铜厚");
  assertLayer(layer);
  return (["ipc2221", "ipc2152"] as const).map(standard => {
    const deltaTC = standard === "ipc2221"
      ? ipc2221DeltaTC(options)
      : ipc2152DeltaTC(options);
    return resultFor(standard, widthMils, thicknessMils, currentA, deltaTC);
  });
}
