/**
 * 数据容量换算核心，独立于 React、BOM、store、Worker 与网络。
 *
 * 十进制：1 KB = 1000 B、1 MB = 1000 KB、1 GB = 1000 MB、1 TB = 1000 GB。
 * 二进制：1 KiB = 1024 B、1 MiB = 1024 KiB、1 GiB = 1024 MiB、1 TiB = 1024 GiB。
 * 同时输出两种标准，避免硬盘厂商标称与操作系统显示混淆。
 */
import { formatSignificant } from "../../lib/measure";

export type DataStandard = "decimal" | "binary";
export type DataUnit = "byte" | "kb" | "mb" | "gb" | "tb" | "kib" | "mib" | "gib" | "tib";

export interface DataUnitDefinition {
  unit: DataUnit;
  label: string;
  symbol: string;
  bytes: number;
  standard: DataStandard;
}

export const DATA_UNITS: readonly DataUnitDefinition[] = [
  {unit: "byte", label: "字节", symbol: "B", bytes: 1, standard: "decimal"},
  {unit: "kb", label: "千字节", symbol: "KB", bytes: 1e3, standard: "decimal"},
  {unit: "mb", label: "兆字节", symbol: "MB", bytes: 1e6, standard: "decimal"},
  {unit: "gb", label: "吉字节", symbol: "GB", bytes: 1e9, standard: "decimal"},
  {unit: "tb", label: "太字节", symbol: "TB", bytes: 1e12, standard: "decimal"},
  {unit: "kib", label: "千二进制字节", symbol: "KiB", bytes: 1024, standard: "binary"},
  {unit: "mib", label: "兆二进制字节", symbol: "MiB", bytes: 1024 ** 2, standard: "binary"},
  {unit: "gib", label: "吉二进制字节", symbol: "GiB", bytes: 1024 ** 3, standard: "binary"},
  {unit: "tib", label: "太二进制字节", symbol: "TiB", bytes: 1024 ** 4, standard: "binary"},
];

const BY_UNIT: Record<DataUnit, DataUnitDefinition> = Object.fromEntries(
  DATA_UNITS.map(definition => [definition.unit, definition]),
) as Record<DataUnit, DataUnitDefinition>;

export function dataUnitDefinition(unit: DataUnit): DataUnitDefinition {
  return BY_UNIT[unit];
}

export function unitsForStandard(standard: DataStandard): readonly DataUnitDefinition[] {
  if (standard === "decimal") return DATA_UNITS.filter(definition => definition.unit === "byte" || definition.standard === "decimal");
  if (standard === "binary") return DATA_UNITS.filter(definition => definition.unit === "byte" || definition.standard === "binary");
  throw new Error("未知的数据标准。");
}

/** 切换十进制/二进制时把 KB↔KiB、MB↔MiB 等对应起来，B 保持不变。 */
export function convertDataUnit(unit: DataUnit, standard: DataStandard): DataUnit {
  const definition = BY_UNIT[unit];
  if (!definition) throw new Error("未知的数据单位。");
  if (standard !== "decimal" && standard !== "binary") throw new Error("未知的数据标准。");
  if (unit === "byte") return "byte";
  if (standard === "decimal") return unit.replace("ib", "b") as DataUnit;
  return (unit.endsWith("ib") ? unit : unit.replace(/b$/, "ib")) as DataUnit;
}

function assertNonNegative(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label}必须是大于或等于 0 的有限数。`);
  return value;
}

function checked(value: number, message: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(message);
  return value;
}

export function toBytes(value: number, unit: DataUnit): number {
  const amount = assertNonNegative(value, "数据大小");
  const definition = BY_UNIT[unit];
  if (!definition) throw new Error("未知的数据单位。");
  return checked(amount * definition.bytes, "数据大小超出可换算范围。");
}

export function fromBytes(bytes: number, unit: DataUnit): number {
  const amount = assertNonNegative(bytes, "字节数");
  const definition = BY_UNIT[unit];
  if (!definition) throw new Error("未知的数据单位。");
  return checked(amount / definition.bytes, "数据大小超出可换算范围。");
}

export interface DataConversion {
  bytes: number;
  decimal: {unit: DataUnit; value: number}[];
  binary: {unit: DataUnit; value: number}[];
}

export function convertDataSize(value: number, from: DataUnit): DataConversion {
  const bytes = toBytes(value, from);
  return {
    bytes,
    decimal: unitsForStandard("decimal").map(definition => ({unit: definition.unit, value: fromBytes(bytes, definition.unit)})),
    binary: unitsForStandard("binary").map(definition => ({unit: definition.unit, value: fromBytes(bytes, definition.unit)})),
  };
}

/** 结果表展示：保留 8 位有效数字，去掉浮点尾差。 */
export function formatDataSize(value: number, unit: DataUnit): string {
  return `${formatSignificant(value, 8)} ${BY_UNIT[unit].symbol}`;
}

/** 摘要展示：保留 6 位有效数字。 */
export function formatDataSummary(value: number, unit: DataUnit): string {
  return `${formatSignificant(value, 6)} ${BY_UNIT[unit].symbol}`;
}
