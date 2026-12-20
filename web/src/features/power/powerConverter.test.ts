import { describe, expect, it } from "vitest";
import {
  POWER_REFERENCE_DBM, POWER_UNITS, convertPower, formatPower, fromWatts,
  powerUnitDefinition, toWatts,
} from "./powerConverter";

describe("功率单位换算", () => {
  it("1 W 等于 1000 mW、0 dBW、30 dBm", () => {
    expect(convertPower(1, "w")).toEqual({w: 1, mw: 1000, dbw: 0, dbm: 30});
    expect(formatPower(1, "w")).toBe("1 W");
    expect(formatPower(1000, "mw")).toBe("1000 mW");
    expect(formatPower(0, "dbw")).toBe("0 dBW");
    expect(formatPower(30, "dbm")).toBe("30 dBm");
  });
  it("0 dBm 等于 1 mW、0.001 W、-30 dBW", () => {
    const result = convertPower(0, "dbm");
    expect(result.w).toBeCloseTo(0.001, 12);
    expect(result.mw).toBeCloseTo(1, 12);
    expect(result.dbw).toBeCloseTo(-30, 12);
    expect(result.dbm).toBeCloseTo(0, 12);
  });
  it("30 dBm、0 dBW、1 W 为同一功率点", () => {
    expect(convertPower(30, "dbm")).toEqual(convertPower(0, "dbw"));
    expect(convertPower(0, "dbw")).toEqual(convertPower(1, "w"));
  });
  it("负 dB 值可换算为小于 1 mW 的线性功率", () => {
    expect(convertPower(-10, "dbm").w).toBeCloseTo(0.0001, 12);
    expect(convertPower(-10, "dbm").mw).toBeCloseTo(0.1, 12);
    expect(convertPower(-10, "dbm").dbw).toBeCloseTo(-40, 12);
    expect(convertPower(-40, "dbw").dbm).toBeCloseTo(-10, 12);
    expect(formatPower(convertPower(-10, "dbm").w, "w")).toBe("0.0001 W");
    expect(formatPower(convertPower(-10, "dbm").mw, "mw")).toBe("0.1 mW");
  });
  it("从 mW 与 W 输入换算并保留 6 位有效数字", () => {
    const fromMw = convertPower(100, "mw");
    expect(fromMw.w).toBeCloseTo(0.1, 12);
    expect(fromMw.dbw).toBeCloseTo(-10, 12);
    expect(fromMw.dbm).toBeCloseTo(20, 12);
    const fromW = convertPower(0.5, "w");
    expect(fromW.mw).toBeCloseTo(500, 12);
    expect(formatPower(fromW.dbw, "dbw")).toBe("-3.0103 dBW");
    expect(formatPower(fromW.dbm, "dbm")).toBe("26.9897 dBm");
    expect(formatPower(convertPower(2, "w").dbw, "dbw")).toBe("3.0103 dBW");
    expect(formatPower(convertPower(2, "w").dbm, "dbm")).toBe("33.0103 dBm");
  });
  it("dBm = dBW + 30 对常用参考点成立", () => {
    for (const dbm of POWER_REFERENCE_DBM) {
      const result = convertPower(dbm, "dbm");
      expect(result.dbm).toBeCloseTo(dbm, 12);
      expect(result.dbm).toBeCloseTo(result.dbw + 30, 12);
    }
    expect(convertPower(0, "dbm").dbw).toBeCloseTo(-30, 12);
    expect(convertPower(40, "dbm").w).toBeCloseTo(10, 12);
  });
  it("dB 与线性功率往返一致", () => {
    for (const watts of [1e-6, 0.001, 0.5, 1, 2, 10, 1000]) {
      const dbw = fromWatts(watts, "dbw");
      const dbm = fromWatts(watts, "dbm");
      expect(toWatts(dbw, "dbw") / watts).toBeCloseTo(1, 12);
      expect(toWatts(dbm, "dbm") / watts).toBeCloseTo(1, 12);
      expect(dbm - dbw).toBeCloseTo(30, 12);
    }
  });
  it("线性单位拒绝 0 与负数，dB 单位接受 0 与负数", () => {
    expect(() => convertPower(0, "w")).toThrow("必须大于 0");
    expect(() => convertPower(-1, "mw")).toThrow("必须大于 0");
    expect(convertPower(0, "dbw").w).toBe(1);
    expect(convertPower(-30, "dbm").w).toBeCloseTo(1e-6, 15);
    expect(toWatts(-30, "dbm")).toBeCloseTo(1e-6, 15);
  });
  it("非有限数值与溢出/下溢给出错误", () => {
    expect(() => convertPower(Number.NaN, "dbm")).toThrow("功率数值无效");
    expect(() => convertPower(Number.POSITIVE_INFINITY, "w")).toThrow("功率数值无效");
    expect(() => convertPower(4000, "dbm")).toThrow("超出可换算范围");
    expect(() => convertPower(-4000, "dbm")).toThrow("超出可换算范围");
    expect(() => convertPower(1e308, "w")).toThrow("超出可换算范围");
    expect(() => fromWatts(1e308, "mw")).toThrow("超出可换算范围");
    expect(() => fromWatts(0, "dbw")).toThrow("超出可换算范围");
  });
  it("单位定义包含 W、mW、dBW、dBm 且符号正确", () => {
    expect(POWER_UNITS.map(unit => unit.unit)).toEqual(["w", "mw", "dbw", "dbm"]);
    expect(powerUnitDefinition("w")).toEqual({unit: "w", label: "瓦", symbol: "W"});
    expect(powerUnitDefinition("mw").symbol).toBe("mW");
    expect(powerUnitDefinition("dbw").symbol).toBe("dBW");
    expect(powerUnitDefinition("dbm").symbol).toBe("dBm");
  });
});
