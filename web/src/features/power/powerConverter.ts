/**
 * 功率单位换算：W、mW、dBW、dBm。
 * dBW 以 1 W 为参考，dBm 以 1 mW 为参考；dBm = dBW + 30。
 */
import { formatSignificant } from "../../lib/measure";

export type PowerUnit = "w" | "mw" | "dbw" | "dbm";

export interface PowerUnitDefinition {
  unit: PowerUnit;
  label: string;
  symbol: string;
}

export const POWER_UNITS: readonly PowerUnitDefinition[] = [
  {unit: "w", label: "瓦", symbol: "W"},
  {unit: "mw", label: "毫瓦", symbol: "mW"},
  {unit: "dbw", label: "分贝瓦", symbol: "dBW"},
  {unit: "dbm", label: "分贝毫瓦", symbol: "dBm"},
];

const BY_UNIT: Record<PowerUnit, PowerUnitDefinition> = Object.fromEntries(
  POWER_UNITS.map(definition => [definition.unit, definition]),
) as Record<PowerUnit, PowerUnitDefinition>;

export function powerUnitDefinition(unit: PowerUnit): PowerUnitDefinition {
  return BY_UNIT[unit];
}

function positiveFiniteWatts(watts: number): number {
  if (!Number.isFinite(watts) || watts <= 0) throw new Error("功率超出可换算范围。");
  return watts;
}

/** 把输入单位的功率换算为瓦（W）。线性单位必须大于 0；dB 单位允许任意有限实数。 */
export function toWatts(value: number, unit: PowerUnit): number {
  if (!Number.isFinite(value)) throw new Error("功率数值无效。");
  if (unit === "w" || unit === "mw") {
    if (value <= 0) throw new Error("W / mW 功率必须大于 0，0 或负功率无法换算为 dBW / dBm。");
    return positiveFiniteWatts(unit === "w" ? value : value / 1000);
  }
  if (unit === "dbw") return positiveFiniteWatts(Math.pow(10, value / 10));
  return positiveFiniteWatts(Math.pow(10, (value - 30) / 10));
}

/** 从瓦（W）换算到目标单位；dBm = dBW + 30。 */
export function fromWatts(watts: number, unit: PowerUnit): number {
  const base = positiveFiniteWatts(watts);
  if (unit === "w") return base;
  if (unit === "mw") return positiveFiniteWatts(base * 1000);
  if (unit === "dbw") return 10 * Math.log10(base);
  return 10 * Math.log10(positiveFiniteWatts(base * 1000));
}

export function convertPower(value: number, from: PowerUnit): Record<PowerUnit, number> {
  const watts = toWatts(value, from);
  return {
    w: watts,
    mw: fromWatts(watts, "mw"),
    dbw: fromWatts(watts, "dbw"),
    dbm: fromWatts(watts, "dbm"),
  };
}

/** 换算结果展示：保留 6 位有效数字，去掉浮点尾差。 */
export function formatPower(value: number, unit: PowerUnit): string {
  return `${formatSignificant(value, 6)} ${BY_UNIT[unit].symbol}`;
}

/** 页面速查表的常用 dBm 参考点，由同一换算函数生成。 */
export const POWER_REFERENCE_DBM: readonly number[] = [-30, -10, 0, 10, 20, 30, 40];
