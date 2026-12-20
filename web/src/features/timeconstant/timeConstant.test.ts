import { describe, expect, it } from "vitest";
import {
  CAPACITANCE_UNITS, RESISTANCE_UNITS, TAU_MULTIPLES, TIME_UNITS, capacitanceToFarads,
  chargeProgress, chargeTimeToVoltage, chargeVoltage, cutoffFrequencyHz, dischargeProgress,
  dischargeTimeToVoltage, dischargeVoltage, formatCapacitance, formatFrequency, formatPercent,
  formatResistance, formatTime, formatVoltage, resistanceToOhms, riseTimeSeconds,
  settleTimeSeconds, timeConstantSeconds, timeToSeconds,
} from "./timeConstant";

describe("电容时间常数计算", () => {
  it("1 kΩ 与 100 nF 的时间常数为 100 µs", () => {
    const ohms = resistanceToOhms(1, "kohm");
    const farads = capacitanceToFarads(100, "nf");
    expect(ohms).toBe(1000);
    expect(farads).toBeCloseTo(1e-7, 15);
    expect(timeConstantSeconds(ohms, farads)).toBeCloseTo(1e-4, 12);
    expect(formatTime(timeConstantSeconds(ohms, farads))).toBe("100 µs");
    expect(formatResistance(ohms)).toBe("1 kΩ");
    expect(formatCapacitance(farads)).toBe("100 nF");
  });
  it("支持 Ω/kΩ/MΩ、pF～F 与 ns～s 单位换算", () => {
    expect(timeConstantSeconds(resistanceToOhms(1, "mohm"), capacitanceToFarads(1, "uf"))).toBeCloseTo(1, 12);
    expect(timeConstantSeconds(resistanceToOhms(10, "kohm"), capacitanceToFarads(10, "nf"))).toBeCloseTo(1e-4, 12);
    expect(timeConstantSeconds(resistanceToOhms(1, "ohm"), capacitanceToFarads(1, "f"))).toBeCloseTo(1, 12);
    expect(timeToSeconds(1, "ms")).toBeCloseTo(1e-3, 12);
    expect(timeToSeconds(100, "us")).toBeCloseTo(1e-4, 12);
    expect(timeToSeconds(1000, "ns")).toBeCloseTo(1e-6, 12);
    expect(timeToSeconds(0, "s")).toBe(0);
    expect(RESISTANCE_UNITS.map(unit => unit.symbol)).toEqual(["Ω", "kΩ", "MΩ"]);
    expect(CAPACITANCE_UNITS.map(unit => unit.symbol)).toEqual(["pF", "nF", "µF", "mF", "F"]);
    expect(TIME_UNITS.map(unit => unit.symbol)).toEqual(["ns", "µs", "ms", "s"]);
  });
  it("由时间常数得到截止频率、10–90% 上升时间与 5τ 稳定时间", () => {
    const tau = 1e-4;
    expect(cutoffFrequencyHz(1000, 1e-7)).toBeCloseTo(1591.5494309189537, 9);
    expect(formatFrequency(cutoffFrequencyHz(1000, 1e-7))).toBe("1.5915 kHz");
    expect(riseTimeSeconds(tau)).toBeCloseTo(2.1972245773362194e-4, 12);
    expect(formatTime(riseTimeSeconds(tau))).toBe("219.72 µs");
    expect(settleTimeSeconds(tau)).toBeCloseTo(5e-4, 12);
    expect(formatTime(settleTimeSeconds(tau))).toBe("500 µs");
  });
  it("充电与放电电压随时间变化：0、1τ 与足够长时间", () => {
    const tau = 1e-4;
    expect(chargeVoltage(5, 0, tau)).toBe(0);
    expect(dischargeVoltage(5, 0, tau)).toBe(5);
    expect(chargeVoltage(5, tau, tau)).toBeCloseTo(3.1606027941427883, 12);
    expect(dischargeVoltage(5, tau, tau)).toBeCloseTo(1.8393972058572117, 12);
    expect(formatVoltage(chargeVoltage(5, tau, tau))).toBe("3.1606 V");
    expect(formatVoltage(dischargeVoltage(5, tau, tau))).toBe("1.8394 V");
    expect(formatPercent(chargeVoltage(5, tau, tau) / 5)).toBe("63.212%");
    expect(formatPercent(dischargeVoltage(5, tau, tau) / 5)).toBe("36.788%");
    expect(chargeVoltage(5, 10 * tau, tau)).toBeCloseTo(4.999773000351188, 12);
    expect(dischargeVoltage(5, 10 * tau, tau)).toBeCloseTo(5 * Math.exp(-10), 12);
  });
  it("充电到目标电压所需时间，支持 0 与半电压边界", () => {
    const tau = 1e-4;
    expect(chargeTimeToVoltage(5, 3.3, tau)).toBeCloseTo(1.0788096613719298e-4, 12);
    expect(formatTime(chargeTimeToVoltage(5, 3.3, tau))).toBe("107.88 µs");
    expect(chargeTimeToVoltage(5, 0, tau)).toBe(0);
    expect(formatTime(chargeTimeToVoltage(5, 0, tau))).toBe("0 s");
    expect(chargeTimeToVoltage(5, 2.5, tau)).toBeCloseTo(tau * Math.log(2), 12);
    expect(chargeTimeToVoltage(5, 2.5, tau) / tau).toBeCloseTo(0.6931471805599453, 12);
  });
  it("放电到目标电压所需时间，支持初始电压边界", () => {
    const tau = 1e-4;
    expect(dischargeTimeToVoltage(5, 3.3, tau)).toBeCloseTo(4.155154439616659e-5, 12);
    expect(formatTime(dischargeTimeToVoltage(5, 3.3, tau))).toBe("41.552 µs");
    expect(dischargeTimeToVoltage(5, 5, tau)).toBe(0);
    expect(dischargeTimeToVoltage(5, 2.5, tau)).toBeCloseTo(tau * Math.log(2), 12);
  });
  it("τ 倍数对应的充电进度与放电剩余比例", () => {
    expect(TAU_MULTIPLES).toEqual([1, 2, 3, 4, 5]);
    expect(formatPercent(chargeProgress(1))).toBe("63.212%");
    expect(formatPercent(dischargeProgress(1))).toBe("36.788%");
    expect(formatPercent(chargeProgress(2))).toBe("86.466%");
    expect(formatPercent(dischargeProgress(2))).toBe("13.534%");
    expect(formatPercent(chargeProgress(3))).toBe("95.021%");
    expect(formatPercent(dischargeProgress(3))).toBe("4.9787%");
    expect(formatPercent(chargeProgress(4))).toBe("98.168%");
    expect(formatPercent(dischargeProgress(4))).toBe("1.8316%");
    expect(formatPercent(chargeProgress(5))).toBe("99.326%");
    expect(formatPercent(dischargeProgress(5))).toBe("0.67379%");
  });
  it("目标电压边界校验：充电需小于电源电压，放电需大于 0 且不高于初始电压", () => {
    const tau = 1e-4;
    expect(() => chargeTimeToVoltage(5, -0.1, tau)).toThrow("不能为负数");
    expect(() => chargeTimeToVoltage(5, 5, tau)).toThrow("小于电源电压");
    expect(() => chargeTimeToVoltage(5, 6, tau)).toThrow("小于电源电压");
    expect(() => dischargeTimeToVoltage(5, 0, tau)).toThrow("大于 0");
    expect(() => dischargeTimeToVoltage(5, -1, tau)).toThrow("大于 0");
    expect(() => dischargeTimeToVoltage(5, 6, tau)).toThrow("不能高于初始电压");
    expect(() => chargeTimeToVoltage(5, Number.NaN, tau)).toThrow("目标电压无效");
  });
  it("非正参数、负时间与非有限数值给出错误", () => {
    expect(() => timeConstantSeconds(0, 1e-6)).toThrow("电阻必须大于 0");
    expect(() => timeConstantSeconds(1e3, -1e-6)).toThrow("电容必须大于 0");
    expect(() => timeConstantSeconds(Number.POSITIVE_INFINITY, 1e-6)).toThrow("电阻必须大于 0");
    expect(() => resistanceToOhms(Number.NaN, "kohm")).toThrow("电阻必须大于 0");
    expect(() => capacitanceToFarads(0, "uf")).toThrow("电容必须大于 0");
    expect(() => timeToSeconds(-1, "us")).toThrow("经过时间必须");
    expect(() => chargeVoltage(0, 1e-4, 1e-4)).toThrow("电源电压必须大于 0");
    expect(() => chargeVoltage(5, -1e-4, 1e-4)).toThrow("经过时间必须");
    expect(() => chargeVoltage(5, 1e-4, 0)).toThrow("时间常数必须大于 0");
    expect(() => dischargeVoltage(5, 1e-4, -1)).toThrow("时间常数必须大于 0");
    expect(() => timeConstantSeconds(1e200, 1e200)).toThrow("超出可计算范围");
    expect(() => chargeProgress(0)).toThrow("τ 倍数必须大于 0");
  });
});
