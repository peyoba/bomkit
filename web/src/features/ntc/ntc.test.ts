import { describe, expect, it } from "vitest";
import {
  betaResistanceAt, betaTemperatureFromResistance, buildNtcTable, checkNtc, ntcResistanceAt,
  ntcTemperatureAt, ntcToleranceBandAt, steinhartResistanceAt, steinhartTemperatureFromResistance,
  TEMPERATURE_TABLE_ROW_LIMIT, type BetaModel, type SteinhartModel,
} from "./ntc";

const beta: BetaModel = {model: "beta", r25: 10000, bValue: 3950, r25TolerancePct: 1, bTolerancePct: 1};
const betaExact: BetaModel = {model: "beta", r25: 10000, bValue: 3950, r25TolerancePct: 0, bTolerancePct: 0};
// 示例系数：在 25 °C 与 10 kΩ 处满足 Steinhart–Hart 方程（近似 10 kΩ / B3950 曲线）。
const steinhart: SteinhartModel = {
  model: "steinhart", a: 0.00112937772908134, b: 2.341e-4, c: 8.767e-8, resistanceTolerancePct: 1,
};

describe("NTC B 值方程", () => {
  it("25 °C 时等于 R25，并生成已知参考阻值", () => {
    expect(betaResistanceAt(25, 10000, 3950)).toBe(10000);
    expect(betaResistanceAt(-40, 10000, 3950)).toBeCloseTo(401859.72462500236, 6);
    expect(betaResistanceAt(0, 10000, 3950)).toBeCloseTo(33620.60372143574, 6);
    expect(betaResistanceAt(85, 10000, 3950)).toBeCloseTo(1086.6707693930255, 6);
    expect(betaResistanceAt(125, 10000, 3950)).toBeCloseTo(358.8338772400338, 6);
  });
  it("阻值随温度单调下降", () => {
    const values = [-40, -20, 0, 25, 50, 85, 125].map(temperature => betaResistanceAt(temperature, 10000, 3950));
    for (let index = 1; index < values.length; index++) expect(values[index]).toBeLessThan(values[index - 1]);
  });
  it("反算温度是正查的逆运算", () => {
    expect(betaTemperatureFromResistance(10000, 10000, 3950)).toBe(25);
    expect(betaTemperatureFromResistance(1086.6707693930255, 10000, 3950)).toBeCloseTo(85, 9);
    for (const temperature of [-40, -10, 0, 25, 60, 125]) {
      const resistance = betaResistanceAt(temperature, 10000, 3950);
      expect(betaTemperatureFromResistance(resistance, 10000, 3950)).toBeCloseTo(temperature, 9);
    }
  });
  it("拒绝无效温度、阻值、B 值与超范围反算", () => {
    expect(() => betaResistanceAt(-273.15, 10000, 3950)).toThrow("高于 -273.15");
    expect(() => betaResistanceAt(-300, 10000, 3950)).toThrow("高于 -273.15");
    expect(() => betaResistanceAt(NaN, 10000, 3950)).toThrow("温度");
    expect(() => betaResistanceAt(25, 0, 3950)).toThrow("R25");
    expect(() => betaResistanceAt(25, 10000, 0)).toThrow("B 值");
    expect(() => betaTemperatureFromResistance(0, 10000, 3950)).toThrow("实测电阻");
    expect(() => betaTemperatureFromResistance(1e-309, 10000, 3950)).toThrow("有效范围");
  });
});

describe("NTC 容差带（最坏情况包络）", () => {
  it("25 °C 时容差带等于 R25 ± 1%", () => {
    const band = ntcToleranceBandAt(beta, 25);
    expect(band.min).toBeCloseTo(9900, 9);
    expect(band.max).toBeCloseTo(10100, 9);
  });
  it("高温与低温端按 R25、B 值四角点取包络", () => {
    const high = ntcToleranceBandAt(beta, 125);
    expect(high.min).toBeCloseTo(343.6193141802516, 6);
    expect(high.max).toBeCloseTo(374.68462908471025, 6);
    const low = ntcToleranceBandAt(beta, -40);
    expect(low.min).toBeCloseTo(383414.85229498835, 6);
    expect(low.max).toBeCloseTo(421149.80206249526, 6);
  });
  it("零容差时上下限都等于标称值", () => {
    for (const temperature of [-40, 25, 125]) {
      const nominal = ntcResistanceAt(betaExact, temperature);
      expect(ntcToleranceBandAt(betaExact, temperature)).toEqual({min: nominal, max: nominal});
    }
  });
  it("容差必须在 0 到 100% 之间", () => {
    expect(() => ntcToleranceBandAt({...beta, r25TolerancePct: 100}, 25)).toThrow("R25 容差");
    expect(() => ntcToleranceBandAt({...beta, bTolerancePct: -1}, 25)).toThrow("B 容差");
  });
});

describe("NTC Steinhart–Hart 三系数", () => {
  it("正查阻值：25 °C 回到 10 kΩ，并符合已知参考值", () => {
    expect(steinhartResistanceAt(25, steinhart)).toBeCloseTo(10000, 6);
    expect(steinhartResistanceAt(-40, steinhart)).toBeCloseTo(336214.5939344831, 4);
    expect(steinhartResistanceAt(0, steinhart)).toBeCloseTo(32654.692678148884, 4);
    expect(steinhartResistanceAt(85, steinhart)).toBeCloseTo(1070.2124015231436, 4);
    expect(steinhartResistanceAt(125, steinhart)).toBeCloseTo(340.44722809148993, 4);
  });
  it("反查温度：已知阻值对应温度", () => {
    expect(steinhartTemperatureFromResistance(10000, steinhart)).toBeCloseTo(25, 6);
    expect(steinhartTemperatureFromResistance(1000, steinhart)).toBeCloseTo(87.16091090333782, 6);
    expect(steinhartTemperatureFromResistance(100000, steinhart)).toBeCloseTo(-20.518768964916205, 6);
  });
  it("正查与反查互为逆运算", () => {
    for (const temperature of [-40, 0, 25, 85, 125]) {
      const resistance = steinhartResistanceAt(temperature, steinhart);
      expect(steinhartTemperatureFromResistance(resistance, steinhart)).toBeCloseTo(temperature, 6);
    }
  });
  it("拒绝非单调或不完整的系数与无效输入", () => {
    expect(() => steinhartResistanceAt(25, {...steinhart, b: -1e-4, c: 0})).toThrow("单调");
    expect(() => steinhartResistanceAt(25, {...steinhart, c: -1})).toThrow("单调");
    expect(() => steinhartResistanceAt(25, {...steinhart, a: -100, c: 0})).toThrow("没有有效阻值");
    expect(() => steinhartResistanceAt(-273.15, steinhart)).toThrow("高于 -273.15");
    expect(() => steinhartResistanceAt(25, {...steinhart, a: NaN})).toThrow("有效数字");
    expect(() => steinhartTemperatureFromResistance(0, steinhart)).toThrow("实测电阻");
    expect(() => steinhartTemperatureFromResistance(1e-30, steinhart)).toThrow("有效范围");
  });
  it("Steinhart–Hart 容差带按阻值倍率 ±容差% 简化估算", () => {
    const band = ntcToleranceBandAt(steinhart, 25);
    expect(band.min).toBeCloseTo(9900, 5);
    expect(band.max).toBeCloseTo(10100, 5);
    expect(ntcToleranceBandAt({...steinhart, resistanceTolerancePct: 0}, 25).min)
      .toBeCloseTo(steinhartResistanceAt(25, steinhart), 6);
    expect(() => ntcToleranceBandAt({...steinhart, resistanceTolerancePct: 100}, 25)).toThrow("阻值容差");
  });
});

describe("NTC 温度核查表", () => {
  it("默认 1 °C 步进生成 -40 ～ 125 °C 的 166 行表格", () => {
    const rows = buildNtcTable(beta, {startC: -40, endC: 125});
    expect(rows).toHaveLength(166);
    expect(rows[0].temperatureC).toBe(-40);
    expect(rows[0].nominal).toBeCloseTo(401859.72462500236, 6);
    expect(rows[65].temperatureC).toBe(25);
    expect(rows[65].nominal).toBe(10000);
    expect(rows[165].temperatureC).toBe(125);
    for (const row of rows) {
      expect(row.min).toBeLessThanOrEqual(row.nominal);
      expect(row.max).toBeGreaterThanOrEqual(row.nominal);
    }
  });
  it("支持显式步进，且行数不超过上限", () => {
    const rows = buildNtcTable(beta, {startC: 0, endC: 25, stepC: 5});
    expect(rows.map(row => row.temperatureC)).toEqual([0, 5, 10, 15, 20, 25]);
    expect(() => buildNtcTable(beta, {startC: -40, endC: 125, stepC: 0})).toThrow("步进必须大于 0");
    expect(() => buildNtcTable(beta, {startC: 125, endC: -40})).toThrow("结束温度必须大于或等于起始温度");
    expect(() => buildNtcTable(beta, {startC: -40, endC: 600})).toThrow(`最多 ${TEMPERATURE_TABLE_ROW_LIMIT} 行`);
    expect(() => buildNtcTable(beta, {startC: -273.15, endC: 25})).toThrow("高于 -273.15");
  });
  it("Steinhart–Hart 模型同样能生成表格", () => {
    const rows = buildNtcTable(steinhart, {startC: -40, endC: 125});
    expect(rows).toHaveLength(166);
    expect(rows[65].nominal).toBeCloseTo(10000, 6);
    expect(rows[0].min).toBeLessThan(rows[0].nominal);
    expect(rows[0].max).toBeGreaterThan(rows[0].nominal);
  });
});

describe("NTC 实测电阻核查", () => {
  it("只给电阻时反算温度，不做判定", () => {
    const result = checkNtc(beta, 10000);
    expect(result.derivedTemperatureC).toBeGreaterThanOrEqual(25 - 1e-9);
    expect(result.derivedTemperatureC).toBeLessThanOrEqual(25 + 1e-9);
    expect(result.verdict).toBeNull();
    expect(result.nominal).toBeNull();
    expect(result.measuredTemperatureC).toBeNull();
  });
  it("同时给实测温度时输出标称值、容差带、偏差与判定", () => {
    const inside = checkNtc(beta, 10000, 25);
    expect(inside).toMatchObject({verdict: "in-range", measuredTemperatureC: 25});
    expect(inside.nominal).toBeCloseTo(10000, 9);
    expect(inside.min).toBeCloseTo(9900, 9);
    expect(inside.max).toBeCloseTo(10100, 9);
    expect(inside.deviationPct).toBeCloseTo(0, 9);
    expect(inside.temperatureDeltaC).toBeCloseTo(0, 9);
    expect(checkNtc(beta, 9900, 25).verdict).toBe("in-range");
    expect(checkNtc(beta, 10100, 25).verdict).toBe("in-range");
    expect(checkNtc(beta, 10200, 25).verdict).toBe("above");
    expect(checkNtc(beta, 10200, 25).deviationPct).toBeCloseTo(2, 9);
    expect(checkNtc(beta, 9800, 25).verdict).toBe("below");
  });
  it("温度与阻值不匹配时同时给出反算温度差和判定", () => {
    const result = checkNtc(beta, 10000, 30);
    expect(result.derivedTemperatureC).toBeCloseTo(25, 9);
    expect(result.temperatureDeltaC).toBeCloseTo(-5, 9);
    expect(result.nominal).toBeCloseTo(betaResistanceAt(30, 10000, 3950), 9);
    expect(result.verdict).toBe("above");
  });
  it("Steinhart–Hart 模型也能核查，并拒绝无效输入", () => {
    expect(checkNtc(steinhart, 10000, 25).verdict).toBe("in-range");
    expect(checkNtc(steinhart, 10200, 25).verdict).toBe("above");
    expect(checkNtc(steinhart, 9800, 25).verdict).toBe("below");
    expect(checkNtc(steinhart, 10000).derivedTemperatureC).toBeCloseTo(25, 6);
    expect(() => checkNtc(beta, 0, 25)).toThrow("实测电阻");
    expect(() => checkNtc(beta, 10000, -273.15)).toThrow("高于 -273.15");
    expect(() => checkNtc({...beta, r25: 0}, 10000, 25)).toThrow("R25");
    expect(() => ntcTemperatureAt({model: "beta", r25: 10000, bValue: -1, r25TolerancePct: 0, bTolerancePct: 0}, 10000))
      .toThrow("B 值");
  });
});
