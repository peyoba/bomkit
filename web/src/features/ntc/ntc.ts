/**
 * NTC 热敏电阻阻值/温度核查核心，独立于 React、BOM、store、Worker 与网络。
 *
 * B 值模型：R(T) = R25 · exp(B · (1/T − 1/T0))，T0 = 298.15 K，T = °C + 273.15。
 * Steinhart–Hart：1/T = A + B·lnR + C·(lnR)^3；正查阻值时对 lnR 做数值求解。
 *
 * 容差带：B 值模型取 R25 容差与 B 值容差四个角点包络（最坏情况估算，不是统计分布）；
 * Steinhart–Hart 系数本身不含容差信息，按整体阻值倍率 ±阻值容差% 简化估算。
 */

export const KELVIN_OFFSET = 273.15;
export const REFERENCE_TEMPERATURE_K = 298.15;
export const TEMPERATURE_TABLE_ROW_LIMIT = 500;
export const DEFAULT_TABLE_STEP_C = 1;

export interface BetaModel {
  model: "beta";
  r25: number;
  bValue: number;
  r25TolerancePct: number;
  bTolerancePct: number;
}

export interface SteinhartCoefficients {
  a: number;
  b: number;
  c: number;
}

export interface SteinhartModel extends SteinhartCoefficients {
  model: "steinhart";
  resistanceTolerancePct: number;
}

export type NtcModel = BetaModel | SteinhartModel;

export interface NtcTableRow {
  temperatureC: number;
  nominal: number;
  min: number;
  max: number;
}

export interface NtcTableOptions {
  startC: number;
  endC: number;
  stepC?: number;
}

export type NtcVerdict = "in-range" | "above" | "below";

export interface NtcCheckResult {
  measuredResistance: number;
  derivedTemperatureC: number;
  measuredTemperatureC: number | null;
  nominal: number | null;
  min: number | null;
  max: number | null;
  deviationPct: number | null;
  temperatureDeltaC: number | null;
  verdict: NtcVerdict | null;
}

function validateTemperature(temperatureC: number, label = "温度"): number {
  const kelvin = temperatureC + KELVIN_OFFSET;
  if (!Number.isFinite(temperatureC) || !(kelvin > 0)) throw new Error(`${label}必须高于 -273.15 °C。`);
  return kelvin;
}

function validateResistance(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须大于 0。`);
  return value;
}

function validateBValue(bValue: number): number {
  if (!Number.isFinite(bValue) || bValue <= 0) throw new Error("B 值必须大于 0。");
  return bValue;
}

function validateTolerancePercent(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value >= 100) throw new Error(`${label}必须大于或等于 0 且小于 100%。`);
  return value;
}

function validateSteinhartCoefficients(coefficients: SteinhartCoefficients): void {
  if (!Number.isFinite(coefficients.a)) throw new Error("Steinhart–Hart A 请输入有效数字。");
  if (!Number.isFinite(coefficients.b)) throw new Error("Steinhart–Hart B 请输入有效数字。");
  if (!Number.isFinite(coefficients.c)) throw new Error("Steinhart–Hart C 请输入有效数字。");
}

export function validateModel(model: NtcModel): void {
  if (model.model === "beta") {
    validateResistance(model.r25, "R25");
    validateBValue(model.bValue);
    validateTolerancePercent(model.r25TolerancePct, "R25 容差");
    validateTolerancePercent(model.bTolerancePct, "B 容差");
    return;
  }
  if (model.model === "steinhart") {
    validateSteinhartCoefficients(model);
    validateTolerancePercent(model.resistanceTolerancePct, "阻值容差");
    return;
  }
  throw new Error("未知的 NTC 模型。");
}

export function betaResistanceAt(temperatureC: number, r25: number, bValue: number): number {
  const kelvin = validateTemperature(temperatureC);
  validateResistance(r25, "R25");
  validateBValue(bValue);
  return r25 * Math.exp(bValue * (1 / kelvin - 1 / REFERENCE_TEMPERATURE_K));
}

export function betaTemperatureFromResistance(resistance: number, r25: number, bValue: number): number {
  validateResistance(resistance, "实测电阻");
  validateResistance(r25, "R25");
  validateBValue(bValue);
  const inverseKelvin = 1 / REFERENCE_TEMPERATURE_K + Math.log(resistance / r25) / bValue;
  if (!(inverseKelvin > 0)) throw new Error("阻值超出该 B 值模型的有效范围，无法反算温度。");
  const temperatureC = 1 / inverseKelvin - KELVIN_OFFSET;
  if (!Number.isFinite(temperatureC)) throw new Error("无法反算有效温度，请检查阻值与 B 值。");
  return temperatureC;
}

// lnR 的求解区间：约 3e-7 Ω ～ 1e13 Ω，覆盖常规 NTC 阻值范围。
const STEINHART_LOG_BRACKET: readonly [number, number] = [-15, 30];

function steinhartLogResistanceAt(temperatureC: number, coefficients: SteinhartCoefficients): number {
  const kelvin = validateTemperature(temperatureC);
  validateSteinhartCoefficients(coefficients);
  const target = 1 / kelvin;
  const f = (logResistance: number) =>
    coefficients.a + coefficients.b * logResistance + coefficients.c * logResistance ** 3 - target;
  const slope = (logResistance: number) => coefficients.b + 3 * coefficients.c * logResistance * logResistance;
  const [lo, hi] = STEINHART_LOG_BRACKET;
  const minSlope = coefficients.c > 0 ? coefficients.b : Math.min(slope(lo), slope(hi));
  if (!(minSlope > 0)) throw new Error("Steinhart–Hart 系数在可换算范围内不单调，请检查系数。");
  const fLo = f(lo);
  const fHi = f(hi);
  if (fLo === 0) return lo;
  if (fHi === 0) return hi;
  if (!(fLo < 0 && fHi > 0)) throw new Error("Steinhart–Hart 系数在所选温度下没有有效阻值，请检查系数或温度。");
  let low = lo;
  let high = hi;
  for (let step = 0; step < 200; step++) {
    const mid = (low + high) / 2;
    if (f(mid) < 0) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

export function steinhartResistanceAt(temperatureC: number, coefficients: SteinhartCoefficients): number {
  return Math.exp(steinhartLogResistanceAt(temperatureC, coefficients));
}

export function steinhartTemperatureFromResistance(resistance: number, coefficients: SteinhartCoefficients): number {
  validateResistance(resistance, "实测电阻");
  validateSteinhartCoefficients(coefficients);
  const logResistance = Math.log(resistance);
  const inverseKelvin = coefficients.a + coefficients.b * logResistance + coefficients.c * logResistance ** 3;
  if (!(inverseKelvin > 0)) throw new Error("阻值超出该 Steinhart–Hart 模型的有效范围，无法反算温度。");
  const temperatureC = 1 / inverseKelvin - KELVIN_OFFSET;
  if (!Number.isFinite(temperatureC)) throw new Error("无法反算有效温度，请检查阻值与系数。");
  return temperatureC;
}

export function ntcResistanceAt(model: NtcModel, temperatureC: number): number {
  validateModel(model);
  return model.model === "beta"
    ? betaResistanceAt(temperatureC, model.r25, model.bValue)
    : steinhartResistanceAt(temperatureC, model);
}

export function ntcTemperatureAt(model: NtcModel, resistance: number): number {
  validateModel(model);
  return model.model === "beta"
    ? betaTemperatureFromResistance(resistance, model.r25, model.bValue)
    : steinhartTemperatureFromResistance(resistance, model);
}

export function ntcToleranceBandAt(model: NtcModel, temperatureC: number): {min: number; max: number} {
  validateModel(model);
  if (model.model === "beta") {
    const r25Factors = [1 - model.r25TolerancePct / 100, 1 + model.r25TolerancePct / 100];
    const bFactors = [1 - model.bTolerancePct / 100, 1 + model.bTolerancePct / 100];
    const corners: number[] = [];
    for (const r25Factor of r25Factors) {
      for (const bFactor of bFactors) {
        corners.push(betaResistanceAt(temperatureC, model.r25 * r25Factor, model.bValue * bFactor));
      }
    }
    return {min: Math.min(...corners), max: Math.max(...corners)};
  }
  const nominal = steinhartResistanceAt(temperatureC, model);
  const tolerance = model.resistanceTolerancePct / 100;
  return {min: nominal * (1 - tolerance), max: nominal * (1 + tolerance)};
}

export function buildNtcTable(model: NtcModel, options: NtcTableOptions): NtcTableRow[] {
  validateModel(model);
  const {startC, endC} = options;
  const stepC = options.stepC ?? DEFAULT_TABLE_STEP_C;
  if (!Number.isFinite(startC) || !Number.isFinite(endC)) throw new Error("温度范围请输入有效数字。");
  if (!Number.isFinite(stepC) || stepC <= 0) throw new Error("温度步进必须大于 0。");
  if (endC < startC) throw new Error("结束温度必须大于或等于起始温度。");
  validateTemperature(startC, "起始温度");
  validateTemperature(endC, "结束温度");
  const rowCount = Math.floor((endC - startC) / stepC + 1e-9) + 1;
  if (rowCount > TEMPERATURE_TABLE_ROW_LIMIT) {
    throw new Error(`核查表最多 ${TEMPERATURE_TABLE_ROW_LIMIT} 行，请缩短温度范围或增大步进。`);
  }
  const rows: NtcTableRow[] = [];
  for (let index = 0; index < rowCount; index++) {
    const temperatureC = Number((startC + index * stepC).toFixed(6));
    rows.push({
      temperatureC,
      nominal: ntcResistanceAt(model, temperatureC),
      ...ntcToleranceBandAt(model, temperatureC),
    } as NtcTableRow);
  }
  return rows;
}

export function checkNtc(
  model: NtcModel,
  measuredResistance: number,
  measuredTemperatureC?: number | null,
): NtcCheckResult {
  validateModel(model);
  validateResistance(measuredResistance, "实测电阻");
  const derivedTemperatureC = ntcTemperatureAt(model, measuredResistance);
  const hasMeasuredTemperature = measuredTemperatureC !== undefined && measuredTemperatureC !== null;
  if (!hasMeasuredTemperature) {
    return {
      measuredResistance,
      derivedTemperatureC,
      measuredTemperatureC: null,
      nominal: null,
      min: null,
      max: null,
      deviationPct: null,
      temperatureDeltaC: null,
      verdict: null,
    };
  }
  validateTemperature(measuredTemperatureC, "实测温度");
  const nominal = ntcResistanceAt(model, measuredTemperatureC);
  const {min, max} = ntcToleranceBandAt(model, measuredTemperatureC);
  const epsilon = Math.max(nominal, 1) * 1e-12;
  const verdict: NtcVerdict = measuredResistance > max + epsilon
    ? "above"
    : measuredResistance < min - epsilon
      ? "below"
      : "in-range";
  return {
    measuredResistance,
    derivedTemperatureC,
    measuredTemperatureC,
    nominal,
    min,
    max,
    deviationPct: (measuredResistance - nominal) / nominal * 100,
    temperatureDeltaC: derivedTemperatureC - measuredTemperatureC,
    verdict,
  };
}
