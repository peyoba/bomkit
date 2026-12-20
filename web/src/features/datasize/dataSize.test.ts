import { describe, expect, it } from "vitest";
import {
  DATA_UNITS, convertDataSize, convertDataUnit, dataUnitDefinition, formatDataSize,
  formatDataSummary, fromBytes, toBytes, unitsForStandard,
} from "./dataSize";

describe("数据容量换算", () => {
  it("1 GB 的十进制与二进制结果", () => {
    const result = convertDataSize(1, "gb");
    expect(result.bytes).toBe(1e9);
    const decimal = Object.fromEntries(result.decimal.map(row => [row.unit, row.value]));
    expect(decimal).toEqual({byte: 1e9, kb: 1e6, mb: 1000, gb: 1, tb: 0.001});
    const binary = Object.fromEntries(result.binary.map(row => [row.unit, row.value]));
    expect(binary.byte).toBe(1e9);
    expect(binary.kib).toBeCloseTo(976562.5, 6);
    expect(binary.mib).toBeCloseTo(953.67431640625, 6);
    expect(binary.gib).toBeCloseTo(1e9 / 1024 ** 3, 12);
    expect(binary.tib).toBeCloseTo(1e9 / 1024 ** 4, 12);
    expect(formatDataSize(binary.kib, "kib")).toBe("976562.5 KiB");
    expect(formatDataSize(binary.mib, "mib")).toBe("953.67432 MiB");
    expect(formatDataSize(binary.gib, "gib")).toBe("0.93132257 GiB");
    expect(formatDataSize(binary.tib, "tib")).toBe("0.0009094947 TiB");
  });
  it("1 GiB 与 1 KiB 的换算", () => {
    const gib = convertDataSize(1, "gib");
    expect(gib.bytes).toBe(1024 ** 3);
    const decimal = Object.fromEntries(gib.decimal.map(row => [row.unit, row.value]));
    expect(decimal.gb).toBeCloseTo(1.073741824, 12);
    expect(formatDataSize(decimal.gb, "gb")).toBe("1.0737418 GB");
    const binary = Object.fromEntries(gib.binary.map(row => [row.unit, row.value]));
    expect(binary.mib).toBe(1024);
    expect(binary.gib).toBe(1);
    expect(toBytes(1, "kib")).toBe(1024);
    expect(toBytes(1, "kb")).toBe(1000);
    expect(fromBytes(1024, "kib")).toBe(1);
    expect(fromBytes(1000, "kb")).toBe(1);
    expect(formatDataSummary(1e9 / 1024 ** 3, "gib")).toBe("0.931323 GiB");
  });
  it("0 与小数容量合法，负值与非有限数报错", () => {
    expect(toBytes(0, "gb")).toBe(0);
    expect(convertDataSize(0, "gb").bytes).toBe(0);
    expect(formatDataSize(fromBytes(0, "kib"), "kib")).toBe("0 KiB");
    expect(toBytes(1.5, "gb")).toBe(1.5e9);
    expect(() => toBytes(-1, "gb")).toThrow("大于或等于 0");
    expect(() => fromBytes(-1, "kb")).toThrow("大于或等于 0");
    expect(() => toBytes(Number.NaN, "kb")).toThrow("大于或等于 0");
    expect(() => toBytes(Number.POSITIVE_INFINITY, "kb")).toThrow("大于或等于 0");
    expect(() => toBytes(1e308, "tb")).toThrow("超出可换算范围");
    expect(() => toBytes(1, "bad" as never)).toThrow("未知的数据单位");
  });
  it("十进制/二进制单位列表与切换映射正确", () => {
    expect(unitsForStandard("decimal").map(unit => unit.symbol)).toEqual(["B", "KB", "MB", "GB", "TB"]);
    expect(unitsForStandard("binary").map(unit => unit.symbol)).toEqual(["B", "KiB", "MiB", "GiB", "TiB"]);
    expect(DATA_UNITS.map(unit => unit.unit)).toEqual(["byte", "kb", "mb", "gb", "tb", "kib", "mib", "gib", "tib"]);
    expect(convertDataUnit("kb", "binary")).toBe("kib");
    expect(convertDataUnit("gib", "decimal")).toBe("gb");
    expect(convertDataUnit("byte", "binary")).toBe("byte");
    expect(dataUnitDefinition("gib").bytes).toBe(1024 ** 3);
    expect(dataUnitDefinition("gb").bytes).toBe(1e9);
    expect(() => convertDataUnit("kb", "bad" as never)).toThrow("未知的数据标准");
    expect(() => unitsForStandard("bad" as never)).toThrow("未知的数据标准");
  });
});
