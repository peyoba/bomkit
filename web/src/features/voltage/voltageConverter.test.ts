import { describe, expect, it } from "vitest";
import {
  VOLTAGE_REFERENCE_DBUV, VOLTAGE_UNITS, convertVoltage, formatVoltage, fromVolts, toVolts,
  voltageUnitDefinition,
} from "./voltageConverter";

describe("电压单位换算", () => {
  it("1 V 等于 1000 mV、1000000 µV、0 dBV、120 dBuV", () => {
    expect(convertVoltage(1, "v")).toEqual({v: 1, mv: 1000, uv: 1000000, dbv: 0, dbuv: 120});
    expect(formatVoltage(1, "v")).toBe("1 V");
    expect(formatVoltage(1000, "mv")).toBe("1000 mV");
    expect(formatVoltage(1000000, "uv")).toBe("1000000 µV");
    expect(formatVoltage(0, "dbv")).toBe("0 dBV");
    expect(formatVoltage(120, "dbuv")).toBe("120 dBuV");
  });
  it("1 mV 为 -60 dBV / 60 dBuV，1 µV 为 -120 dBV / 0 dBuV", () => {
    const mv = convertVoltage(1, "mv");
    expect(mv.v).toBeCloseTo(0.001, 12);
    expect(mv.uv).toBeCloseTo(1000, 12);
    expect(mv.dbv).toBeCloseTo(-60, 12);
    expect(mv.dbuv).toBeCloseTo(60, 12);
    const uv = convertVoltage(1, "uv");
    expect(uv.v).toBeCloseTo(1e-6, 18);
    expect(uv.mv).toBeCloseTo(0.001, 15);
    expect(uv.dbv).toBeCloseTo(-120, 12);
    expect(uv.dbuv).toBeCloseTo(0, 12);
    const tenUv = convertVoltage(10, "uv");
    expect(tenUv.dbv).toBeCloseTo(-100, 12);
    expect(tenUv.dbuv).toBeCloseTo(20, 12);
  });
  it("2 V 与 3.3 V 的 dB 值", () => {
    const two = convertVoltage(2, "v");
    expect(formatVoltage(two.dbv, "dbv")).toBe("6.0206 dBV");
    expect(formatVoltage(two.dbuv, "dbuv")).toBe("126.021 dBuV");
    const threeThree = convertVoltage(3.3, "v");
    expect(formatVoltage(threeThree.dbv, "dbv")).toBe("10.3703 dBV");
    expect(formatVoltage(threeThree.dbuv, "dbuv")).toBe("130.37 dBuV");
  });
  it("dBuV = dBV + 120 对参考点成立，dB 与线性往返一致", () => {
    for (const dbuv of VOLTAGE_REFERENCE_DBUV) {
      const result = convertVoltage(dbuv, "dbuv");
      expect(result.dbuv).toBeCloseTo(dbuv, 12);
      expect(result.dbuv).toBeCloseTo(result.dbv + 120, 12);
    }
    for (const volts of [1e-6, 1e-4, 1e-3, 1, 2, 3.3, 10, 100]) {
      const dbv = fromVolts(volts, "dbv");
      const dbuv = fromVolts(volts, "dbuv");
      expect(toVolts(dbv, "dbv") / volts).toBeCloseTo(1, 12);
      expect(toVolts(dbuv, "dbuv") / volts).toBeCloseTo(1, 12);
      expect(dbuv - dbv).toBeCloseTo(120, 12);
    }
  });
  it("线性单位拒绝 0 与负数，dB 单位接受 0 与负数", () => {
    expect(() => convertVoltage(0, "v")).toThrow("必须大于 0");
    expect(() => convertVoltage(-1, "mv")).toThrow("必须大于 0");
    expect(() => convertVoltage(0, "uv")).toThrow("必须大于 0");
    expect(convertVoltage(0, "dbv").v).toBe(1);
    expect(convertVoltage(-60, "dbv").v).toBeCloseTo(0.001, 12);
    expect(convertVoltage(-120, "dbuv").v).toBeCloseTo(1e-12, 24);
  });
  it("非有限数值与溢出/下溢给出错误", () => {
    expect(() => convertVoltage(Number.NaN, "dbv")).toThrow("电压数值无效");
    expect(() => convertVoltage(Number.POSITIVE_INFINITY, "v")).toThrow("电压数值无效");
    expect(() => convertVoltage(8000, "dbuv")).toThrow("超出可换算范围");
    expect(() => convertVoltage(-8000, "dbuv")).toThrow("超出可换算范围");
    expect(() => convertVoltage(1e308, "v")).toThrow("超出可换算范围");
    expect(() => fromVolts(1e308, "mv")).toThrow("超出可换算范围");
    expect(() => fromVolts(0, "dbv")).toThrow("超出可换算范围");
  });
  it("单位定义包含 V、mV、µV、dBV、dBuV 且符号正确", () => {
    expect(VOLTAGE_UNITS.map(unit => unit.unit)).toEqual(["v", "mv", "uv", "dbv", "dbuv"]);
    expect(voltageUnitDefinition("v").symbol).toBe("V");
    expect(voltageUnitDefinition("mv").symbol).toBe("mV");
    expect(voltageUnitDefinition("uv").symbol).toBe("µV");
    expect(voltageUnitDefinition("dbv").symbol).toBe("dBV");
    expect(voltageUnitDefinition("dbuv").symbol).toBe("dBuV");
  });
});
