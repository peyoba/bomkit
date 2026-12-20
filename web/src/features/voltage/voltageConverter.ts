/**
 * 电压单位换算：V、mV、µV、dBV、dBuV。
 * dBV 以 1 V 为参考，dBuV 以 1 µV 为参考；dBuV = dBV + 120。
 */
import { formatSignificant } from "../../lib/measure";

export type VoltageUnit = "v" | "mv" | "uv" | "dbv" | "dbuv";

export interface VoltageUnitDefinition {
  unit: VoltageUnit;
  label: string;
  symbol: string;
}

export const VOLTAGE_UNITS: readonly VoltageUnitDefinition[] = [
  {unit: "v", label: "伏特", symbol: "V"},
  {unit: "mv", label: "毫伏", symbol: "mV"},
  {unit: "uv", label: "微伏", symbol: "µV"},
  {unit: "dbv", label: "分贝伏", symbol: "dBV"},
  {unit: "dbuv", label: "分贝微伏", symbol: "dBuV"},
];

const BY_UNIT: Record<VoltageUnit, VoltageUnitDefinition> = Object.fromEntries(
  VOLTAGE_UNITS.map(definition => [definition.unit, definition]),
) as Record<VoltageUnit, VoltageUnitDefinition>;

export const VOLTAGE_REFERENCE_DBUV: readonly number[] = [0, 40, 60, 120, 140, 160];

export function voltageUnitDefinition(unit: VoltageUnit): VoltageUnitDefinition {
  return BY_UNIT[unit];
}

function positiveVolts(volts: number): number {
  if (!Number.isFinite(volts) || volts <= 0) throw new Error("电压超出可换算范围。");
  return volts;
}

/** 把输入单位的电压换算为伏特（V）。线性单位必须大于 0；dB 单位允许任意有限实数。 */
export function toVolts(value: number, unit: VoltageUnit): number {
  if (!Number.isFinite(value)) throw new Error("电压数值无效。");
  if (unit === "v" || unit === "mv" || unit === "uv") {
    if (value <= 0) throw new Error("V / mV / µV 电压必须大于 0，0 或负电压无法换算为 dBV / dBuV。");
    if (unit === "v") return positiveVolts(value);
    if (unit === "mv") return positiveVolts(value / 1e3);
    return positiveVolts(value / 1e6);
  }
  if (unit === "dbv") return positiveVolts(Math.pow(10, value / 20));
  return positiveVolts(Math.pow(10, (value - 120) / 20));
}

/** 从伏特（V）换算到目标单位；dBuV = dBV + 120。 */
export function fromVolts(volts: number, unit: VoltageUnit): number {
  const base = positiveVolts(volts);
  if (unit === "v") return base;
  if (unit === "mv") return positiveVolts(base * 1e3);
  if (unit === "uv") return positiveVolts(base * 1e6);
  if (unit === "dbv") return 20 * Math.log10(base);
  return 20 * Math.log10(positiveVolts(base * 1e6));
}

export function convertVoltage(value: number, from: VoltageUnit): Record<VoltageUnit, number> {
  const volts = toVolts(value, from);
  return {
    v: volts,
    mv: fromVolts(volts, "mv"),
    uv: fromVolts(volts, "uv"),
    dbv: fromVolts(volts, "dbv"),
    dbuv: fromVolts(volts, "dbuv"),
  };
}

/** 换算结果展示：保留 6 位有效数字，去掉浮点尾差。 */
export function formatVoltage(value: number, unit: VoltageUnit): string {
  return `${formatSignificant(value, 6)} ${BY_UNIT[unit].symbol}`;
}
