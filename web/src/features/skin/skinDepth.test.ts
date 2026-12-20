import { describe, expect, it } from "vitest";
import {
  FREQUENCY_UNITS, MATERIALS, MU0, REFERENCE_FREQUENCIES_HZ, conductivitySiemensPerMeter,
  formatConductivity, formatFrequency, formatPermeability, formatResistivity, formatSkinDepth,
  frequencyToHertz, hertzToFrequency, resolveResistivity, skinDepthMeters,
} from "./skinDepth";

describe("趋肤深度计算", () => {
  it("铜在 1 MHz 的趋肤深度约为 66.083 µm", () => {
    const resistivity = resolveResistivity("copper");
    expect(resistivity).toBe(1.724e-8);
    const depth = skinDepthMeters(1e6, resistivity, 1);
    expect(depth).toBeCloseTo(6.6083e-5, 9);
    expect(formatSkinDepth(depth)).toBe("66.083 µm");
    expect(formatResistivity(resistivity)).toBe("1.724e-8 Ω·m");
    expect(formatConductivity(conductivitySiemensPerMeter(resistivity))).toBe("58.005 MS/m");
    expect(MU0).toBeCloseTo(1.256637061e-6, 15);
  });
  it("铜在 50 Hz～1 GHz 的趋肤深度与速查表一致", () => {
    const resistivity = resolveResistivity("copper");
    const values = REFERENCE_FREQUENCIES_HZ.map(hz => formatSkinDepth(skinDepthMeters(hz, resistivity)));
    expect(values).toEqual(["9.3455 mm", "2.0897 mm", "660.83 µm", "208.97 µm", "66.083 µm", "20.897 µm", "6.6083 µm", "2.0897 µm"]);
  });
  it("铝、金、银预设与相对磁导率影响", () => {
    expect(formatSkinDepth(skinDepthMeters(1e6, resolveResistivity("aluminum")))).toBe("81.93 µm");
    expect(formatSkinDepth(skinDepthMeters(1e6, resolveResistivity("gold")))).toBe("78.617 µm");
    expect(formatSkinDepth(skinDepthMeters(1e6, resolveResistivity("silver")))).toBe("63.463 µm");
    const copper = skinDepthMeters(1e6, 1.724e-8, 1);
    const mu2 = skinDepthMeters(1e6, 1.724e-8, 2);
    expect(mu2).toBeCloseTo(copper / Math.sqrt(2), 12);
    expect(formatSkinDepth(mu2)).toBe("46.728 µm");
    expect(formatPermeability(1)).toBe("1");
    expect(formatPermeability(2.5)).toBe("2.5");
  });
  it("自定义电阻率与频率单位换算", () => {
    expect(resolveResistivity("custom", 5e-8)).toBe(5e-8);
    expect(formatSkinDepth(skinDepthMeters(1e6, 5e-8))).toBe("112.54 µm");
    expect(frequencyToHertz(1, "ghz")).toBe(1e9);
    expect(frequencyToHertz(1, "thz")).toBe(1e12);
    expect(hertzToFrequency(1e6, "khz")).toBe(1000);
    expect(hertzToFrequency(1e9, "ghz")).toBe(1);
    expect(formatFrequency(1e6)).toBe("1 MHz");
    expect(formatFrequency(1e9)).toBe("1 GHz");
    expect(formatFrequency(50)).toBe("50 Hz");
    for (const unit of FREQUENCY_UNITS.map(definition => definition.unit)) {
      expect(hertzToFrequency(frequencyToHertz(2.5, unit), unit)).toBeCloseTo(2.5, 12);
    }
    expect(MATERIALS.map(material => material.material)).toEqual(["copper", "aluminum", "gold", "silver", "custom"]);
  });
  it("非正输入、未知材料/单位与溢出给出错误", () => {
    expect(() => skinDepthMeters(0, 1.724e-8)).toThrow("频率必须大于 0");
    expect(() => skinDepthMeters(1e6, 0)).toThrow("电阻率必须大于 0");
    expect(() => skinDepthMeters(1e6, 1.724e-8, 0)).toThrow("相对磁导率必须大于 0");
    expect(() => resolveResistivity("custom")).toThrow("自定义电阻率必须");
    expect(() => resolveResistivity("custom", -1)).toThrow("自定义电阻率必须大于 0");
    expect(() => resolveResistivity("bad" as never)).toThrow("未知材料");
    expect(() => frequencyToHertz(1, "bad" as never)).toThrow("未知频率单位");
    expect(() => hertzToFrequency(1, "bad" as never)).toThrow("未知频率单位");
    expect(() => frequencyToHertz(1e308, "thz")).toThrow("超出可计算范围");
    expect(() => skinDepthMeters(1e-320, 1.724e-8)).toThrow("超出可计算范围");
  });
});
