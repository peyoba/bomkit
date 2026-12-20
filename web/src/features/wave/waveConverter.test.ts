import { describe, expect, it } from "vitest";
import {
  FREQUENCY_UNITS, MEDIA, REFERENCE_FREQUENCIES_HZ, SPEED_OF_LIGHT_MPS, WAVELENGTH_UNITS,
  formatFrequency, formatPeriod, formatSpeed, formatVelocityFactor, formatWavelength,
  frequencyFromWavelength, frequencyToHertz, hertzToFrequency, metersToWavelength, periodSeconds,
  velocityFactor, waveSpeedMps, wavelengthFromFrequency, wavelengthToMeters,
} from "./waveConverter";

describe("波长与频率换算", () => {
  it("真空 100 MHz 对应波长 2.99792458 m、周期 10 ns", () => {
    const hz = frequencyToHertz(100, "mhz");
    expect(hz).toBe(100e6);
    const meters = wavelengthFromFrequency(hz, SPEED_OF_LIGHT_MPS);
    expect(meters).toBeCloseTo(2.99792458, 12);
    expect(formatWavelength(meters)).toBe("2.9979 m");
    expect(formatFrequency(hz)).toBe("100 MHz");
    expect(periodSeconds(hz)).toBeCloseTo(1e-8, 18);
    expect(formatPeriod(periodSeconds(hz))).toBe("10 ns");
  });
  it("1 GHz 真空波长为 299.79 mm，1 m 对应 299.79 MHz", () => {
    const meters = wavelengthFromFrequency(1e9, SPEED_OF_LIGHT_MPS);
    expect(meters).toBeCloseTo(0.299792458, 12);
    expect(formatWavelength(meters)).toBe("299.79 mm");
    const hz = frequencyFromWavelength(1, SPEED_OF_LIGHT_MPS);
    expect(hz).toBe(SPEED_OF_LIGHT_MPS);
    expect(formatFrequency(hz)).toBe("299.79 MHz");
  });
  it("支持 Hz～THz 与 km～nm 单位换算并往返一致", () => {
    expect(frequencyToHertz(1, "ghz")).toBe(1e9);
    expect(frequencyToHertz(1, "thz")).toBe(1e12);
    expect(hertzToFrequency(100e6, "hz")).toBe(100e6);
    expect(hertzToFrequency(100e6, "khz")).toBe(100e3);
    expect(hertzToFrequency(100e6, "mhz")).toBe(100);
    expect(hertzToFrequency(100e6, "ghz")).toBe(0.1);
    expect(hertzToFrequency(100e6, "thz")).toBeCloseTo(0.0001, 15);
    for (const unit of FREQUENCY_UNITS.map(definition => definition.unit)) {
      expect(hertzToFrequency(frequencyToHertz(2.5, unit), unit)).toBeCloseTo(2.5, 12);
    }
    expect(wavelengthToMeters(1, "km")).toBe(1000);
    expect(wavelengthToMeters(1, "cm")).toBe(0.01);
    expect(wavelengthToMeters(1, "um")).toBe(1e-6);
    expect(wavelengthToMeters(1, "nm")).toBe(1e-9);
    const meters = 2.99792458;
    expect(metersToWavelength(meters, "km")).toBeCloseTo(0.00299792458, 15);
    expect(metersToWavelength(meters, "cm")).toBeCloseTo(299.792458, 12);
    expect(metersToWavelength(meters, "mm")).toBeCloseTo(2997.92458, 12);
    expect(metersToWavelength(meters, "um")).toBeCloseTo(2997924.58, 8);
    expect(metersToWavelength(meters, "nm")).toBeCloseTo(2997924580, 3);
    for (const unit of WAVELENGTH_UNITS.map(definition => definition.unit)) {
      expect(metersToWavelength(wavelengthToMeters(2.5, unit), unit)).toBeCloseTo(2.5, 12);
    }
  });
  it("介质预设与自定义波速：λ = v / f、f = v / λ", () => {
    expect(waveSpeedMps("vacuum")).toBe(SPEED_OF_LIGHT_MPS);
    expect(waveSpeedMps("coax")).toBeCloseTo(SPEED_OF_LIGHT_MPS * 0.66, 6);
    expect(waveSpeedMps("microstrip")).toBeCloseTo(SPEED_OF_LIGHT_MPS * 0.5, 6);
    expect(waveSpeedMps("custom", 2e8)).toBe(2e8);
    expect(velocityFactor(SPEED_OF_LIGHT_MPS)).toBe(1);
    expect(velocityFactor(2e8)).toBeCloseTo(0.66712819, 8);
    const coaxLambda = wavelengthFromFrequency(100e6, waveSpeedMps("coax"));
    expect(formatWavelength(coaxLambda)).toBe("1.9786 m");
    const microstripLambda = wavelengthFromFrequency(100e6, waveSpeedMps("microstrip"));
    expect(formatWavelength(microstripLambda)).toBe("1.499 m");
    expect(formatFrequency(frequencyFromWavelength(1, waveSpeedMps("coax")))).toBe("197.86 MHz");
    expect(formatSpeed(SPEED_OF_LIGHT_MPS)).toBe("299792458 m/s");
    expect(formatSpeed(waveSpeedMps("coax"))).toBe("197863022 m/s");
    expect(formatSpeed(waveSpeedMps("microstrip"))).toBe("149896229 m/s");
    expect(formatVelocityFactor(SPEED_OF_LIGHT_MPS)).toBe("VF 1");
    expect(formatVelocityFactor(waveSpeedMps("coax"))).toBe("VF 0.66");
    expect(formatVelocityFactor(2e8)).toBe("VF 0.6671");
  });
  it("常用真空参考频率与波长", () => {
    expect(REFERENCE_FREQUENCIES_HZ).toEqual([1e6, 10e6, 100e6, 1e9, 2.4e9, 5.8e9, 10e9]);
    const values = REFERENCE_FREQUENCIES_HZ.map(hz => formatWavelength(wavelengthFromFrequency(hz, SPEED_OF_LIGHT_MPS)));
    expect(values).toEqual(["299.79 m", "29.979 m", "2.9979 m", "299.79 mm", "124.91 mm", "51.688 mm", "29.979 mm"]);
  });
  it("周期格式化覆盖 s 到 fs", () => {
    expect(formatPeriod(periodSeconds(1))).toBe("1 s");
    expect(formatPeriod(periodSeconds(1e3))).toBe("1 ms");
    expect(formatPeriod(periodSeconds(1e6))).toBe("1 µs");
    expect(formatPeriod(periodSeconds(1e9))).toBe("1 ns");
    expect(formatPeriod(periodSeconds(1e12))).toBe("1 ps");
    expect(formatPeriod(periodSeconds(1e14))).toBe("10 fs");
    expect(formatPeriod(periodSeconds(1e15))).toBe("1 fs");
  });
  it("单位定义包含全部频率、波长与介质选项", () => {
    expect(FREQUENCY_UNITS.map(unit => unit.symbol)).toEqual(["Hz", "kHz", "MHz", "GHz", "THz"]);
    expect(WAVELENGTH_UNITS.map(unit => unit.symbol)).toEqual(["km", "m", "cm", "mm", "µm", "nm"]);
    expect(MEDIA.map(definition => definition.medium)).toEqual(["vacuum", "coax", "microstrip", "custom"]);
  });
  it("非正输入、未知单位/介质与溢出给出错误", () => {
    expect(() => frequencyToHertz(0, "mhz")).toThrow("频率必须大于 0");
    expect(() => wavelengthToMeters(-1, "m")).toThrow("波长必须大于 0");
    expect(() => wavelengthFromFrequency(0, SPEED_OF_LIGHT_MPS)).toThrow("频率必须大于 0");
    expect(() => frequencyFromWavelength(1, 0)).toThrow("波速必须大于 0");
    expect(() => waveSpeedMps("custom")).toThrow("自定义波速必须");
    expect(() => waveSpeedMps("custom", -1)).toThrow("自定义波速必须大于 0");
    expect(() => waveSpeedMps("custom", Number.NaN)).toThrow("自定义波速必须大于 0");
    expect(() => frequencyToHertz(1, "bad" as never)).toThrow("未知频率单位");
    expect(() => metersToWavelength(1, "bad" as never)).toThrow("未知波长单位");
    expect(() => waveSpeedMps("bad" as never)).toThrow("未知传播介质");
    expect(() => frequencyToHertz(1e308, "thz")).toThrow("超出可计算范围");
    expect(() => wavelengthFromFrequency(1e-320, SPEED_OF_LIGHT_MPS)).toThrow("超出可计算范围");
    expect(() => frequencyFromWavelength(1e-320, SPEED_OF_LIGHT_MPS)).toThrow("超出可计算范围");
  });
});
