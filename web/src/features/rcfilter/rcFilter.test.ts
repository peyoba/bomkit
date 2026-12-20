import { describe, expect, it } from "vitest";
import {
  CAPACITANCE_UNITS, FREQUENCY_UNITS, RESISTANCE_UNITS, capacitanceForCutoff,
  capacitanceToFarads, cutoffFrequencyHz, formatCapacitance, formatFrequency, formatResistance,
  formatSigned, formatTime, frequencyToHertz, rcResponse, resistanceForCutoff, resistanceToOhms,
  riseTimeSeconds, timeConstantSeconds, type RcFilterType,
} from "./rcFilter";

const oneK = 1000;
const hundredNf = 100e-9;
const fcDefault = 1591.5494309189537;

describe("RC 滤波器单位与换算", () => {
  it("电阻、电容、频率单位换算到 SI 基准", () => {
    expect(RESISTANCE_UNITS.map(unit => unit.label)).toEqual(["Ω", "kΩ", "MΩ"]);
    expect(CAPACITANCE_UNITS.map(unit => unit.label)).toEqual(["pF", "nF", "µF", "mF", "F"]);
    expect(FREQUENCY_UNITS.map(unit => unit.label)).toEqual(["Hz", "kHz", "MHz"]);
    expect(resistanceToOhms(1, "ohm")).toBe(1);
    expect(resistanceToOhms(1, "kohm")).toBe(1000);
    expect(resistanceToOhms(2.2, "mohm")).toBeCloseTo(2.2e6, 6);
    expect(capacitanceToFarads(100, "nf")).toBeCloseTo(1e-7, 15);
    expect(capacitanceToFarads(2.2, "uf")).toBeCloseTo(2.2e-6, 15);
    expect(capacitanceToFarads(4.7, "pf")).toBeCloseTo(4.7e-12, 18);
    expect(capacitanceToFarads(2, "mf")).toBeCloseTo(2e-3, 15);
    expect(capacitanceToFarads(1, "f")).toBe(1);
    expect(frequencyToHertz(1, "hz")).toBe(1);
    expect(frequencyToHertz(1.5915, "khz")).toBeCloseTo(1591.5, 9);
    expect(frequencyToHertz(2, "mhz")).toBe(2e6);
  });
  it("拒绝未知单位与非正数值", () => {
    expect(() => resistanceToOhms(1, "gohm" as never)).toThrow("未知电阻单位");
    expect(() => capacitanceToFarads(1, "ff" as never)).toThrow("未知电容单位");
    expect(() => frequencyToHertz(1, "ghz" as never)).toThrow("未知频率单位");
    expect(() => resistanceToOhms(0, "kohm")).toThrow("电阻");
    expect(() => capacitanceToFarads(-1, "nf")).toThrow("电容");
    expect(() => frequencyToHertz(NaN, "hz")).toThrow("频率");
  });
});

describe("RC 截止频率、时间常数与设计反算", () => {
  it("1 kΩ 与 100 nF 的截止频率、时间常数与上升时间", () => {
    expect(cutoffFrequencyHz(oneK, hundredNf)).toBeCloseTo(fcDefault, 9);
    expect(timeConstantSeconds(oneK, hundredNf)).toBeCloseTo(1e-4, 12);
    expect(riseTimeSeconds(1e-4)).toBeCloseTo(0.00021972245773362194, 12);
  });
  it("按目标截止频率反算 C 或 R，并能正算回目标", () => {
    const cap = capacitanceForCutoff(fcDefault, oneK);
    expect(cap).toBeCloseTo(1e-7, 15);
    expect(cutoffFrequencyHz(oneK, cap)).toBeCloseTo(fcDefault, 9);
    const res = resistanceForCutoff(fcDefault, 1e-7);
    expect(res).toBeCloseTo(1000, 9);
    expect(cutoffFrequencyHz(res, 1e-7)).toBeCloseTo(fcDefault, 9);
  });
  it("截止频率与时间常数随 R、C 单调变化，并拒绝无效输入", () => {
    expect(cutoffFrequencyHz(2 * oneK, hundredNf)).toBeLessThan(fcDefault);
    expect(cutoffFrequencyHz(oneK, 2 * hundredNf)).toBeLessThan(fcDefault);
    expect(timeConstantSeconds(2 * oneK, hundredNf)).toBeGreaterThan(1e-4);
    expect(() => cutoffFrequencyHz(0, hundredNf)).toThrow("电阻");
    expect(() => cutoffFrequencyHz(oneK, 0)).toThrow("电容");
    expect(() => timeConstantSeconds(-1, hundredNf)).toThrow("电阻");
    expect(() => capacitanceForCutoff(0, oneK)).toThrow("目标截止频率");
    expect(() => capacitanceForCutoff(1000, 0)).toThrow("电阻");
    expect(() => resistanceForCutoff(-1000, hundredNf)).toThrow("目标截止频率");
    expect(() => resistanceForCutoff(1000, 0)).toThrow("电容");
    expect(() => riseTimeSeconds(0)).toThrow("时间常数");
  });
});

describe("RC 频率响应（低通 / 高通）", () => {
  it("截止频率处为 -3.01 dB，相移分别为 -45° 与 +45°", () => {
    for (const type of ["lowpass", "highpass"] as const) {
      const response = rcResponse(type, fcDefault, fcDefault);
      expect(response.frequencyRatio).toBeCloseTo(1, 12);
      expect(response.magnitude).toBeCloseTo(0.7071067811865475, 12);
      expect(response.gainDb).toBeCloseTo(-3.010299956639812, 9);
      expect(response.attenuationDb).toBeCloseTo(3.010299956639812, 9);
    }
    expect(rcResponse("lowpass", fcDefault, fcDefault).phaseDeg).toBeCloseTo(-45, 12);
    expect(rcResponse("highpass", fcDefault, fcDefault).phaseDeg).toBeCloseTo(45, 12);
  });
  it("0.1 倍截止频率的参考响应", () => {
    const low = rcResponse("lowpass", 0.1 * fcDefault, fcDefault);
    expect(low.magnitude).toBeCloseTo(0.9950371902099892, 12);
    expect(low.gainDb).toBeCloseTo(-0.04321373782642462, 9);
    expect(low.phaseDeg).toBeCloseTo(-5.710593137499642, 9);
    const high = rcResponse("highpass", 0.1 * fcDefault, fcDefault);
    expect(high.magnitude).toBeCloseTo(0.09950371902099892, 12);
    expect(high.gainDb).toBeCloseTo(-20.043213737826427, 9);
    expect(high.phaseDeg).toBeCloseTo(84.28940686250036, 9);
  });
  it("10 倍截止频率的参考响应", () => {
    const low = rcResponse("lowpass", 10 * fcDefault, fcDefault);
    expect(low.magnitude).toBeCloseTo(0.09950371902099892, 12);
    expect(low.gainDb).toBeCloseTo(-20.043213737826427, 9);
    expect(low.phaseDeg).toBeCloseTo(-84.28940686250036, 9);
    const high = rcResponse("highpass", 10 * fcDefault, fcDefault);
    expect(high.magnitude).toBeCloseTo(0.9950371902099892, 12);
    expect(high.gainDb).toBeCloseTo(-0.04321373782642559, 9);
    expect(high.phaseDeg).toBeCloseTo(5.710593137499642, 9);
  });
  it("低通幅值随频率单调下降，高通单调上升，相移范围符合类型", () => {
    const frequencies = [0.01, 0.1, 0.5, 1, 2, 10, 100].map(ratio => ratio * fcDefault);
    const low = frequencies.map(f => rcResponse("lowpass", f, fcDefault));
    const high = frequencies.map(f => rcResponse("highpass", f, fcDefault));
    for (let index = 1; index < frequencies.length; index++) {
      expect(low[index].magnitude).toBeLessThan(low[index - 1].magnitude);
      expect(high[index].magnitude).toBeGreaterThan(high[index - 1].magnitude);
    }
    for (const item of low) {
      expect(item.phaseDeg).toBeLessThan(0);
      expect(item.phaseDeg).toBeGreaterThan(-90);
    }
    for (const item of high) {
      expect(item.phaseDeg).toBeGreaterThan(0);
      expect(item.phaseDeg).toBeLessThan(90);
    }
  });
  it("拒绝无效频率、未知类型与非有限结果", () => {
    expect(() => rcResponse("lowpass", 0, fcDefault)).toThrow("信号频率");
    expect(() => rcResponse("lowpass", -1, fcDefault)).toThrow("信号频率");
    expect(() => rcResponse("lowpass", fcDefault, 0)).toThrow("截止频率");
    expect(() => rcResponse("bandpass" as RcFilterType, 1000, 1000)).toThrow("滤波器类型");
    expect(() => rcResponse("lowpass", 1e308, 1e-300)).toThrow("可计算范围");
  });
});

describe("RC 展示格式化", () => {
  it("频率按 Hz / kHz / MHz / GHz 自动切换", () => {
    expect(formatFrequency(fcDefault)).toBe("1.5915 kHz");
    expect(formatFrequency(500)).toBe("500 Hz");
    expect(formatFrequency(2.5e6)).toBe("2.5 MHz");
    expect(formatFrequency(1e9)).toBe("1 GHz");
  });
  it("电阻、电容与时间按工程前缀自动切换", () => {
    expect(formatResistance(470)).toBe("470 Ω");
    expect(formatResistance(1000)).toBe("1 kΩ");
    expect(formatResistance(2.2e6)).toBe("2.2 MΩ");
    expect(formatCapacitance(4.7e-12)).toBe("4.7 pF");
    expect(formatCapacitance(100e-9)).toBe("100 nF");
    expect(formatCapacitance(2.2e-6)).toBe("2.2 µF");
    expect(formatCapacitance(0.01)).toBe("10 mF");
    expect(formatCapacitance(1)).toBe("1 F");
    expect(formatTime(0.00021972245773362194)).toBe("219.72 µs");
    expect(formatTime(1e-3)).toBe("1 ms");
    expect(formatTime(1e-9)).toBe("1 ns");
    expect(formatTime(1e-12)).toBe("1 ps");
  });
  it("带符号展示处理正负零", () => {
    expect(formatSigned(45)).toBe("+45");
    expect(formatSigned(-45)).toBe("-45");
    expect(formatSigned(0)).toBe("0");
    expect(formatSigned(-0.0000000000001)).toBe("0");
    expect(() => formatSigned(Infinity)).toThrow("非有限");
  });
});
