import { describe, expect, it } from "vitest";
import {
  COPPER_WEIGHTS, copperWeightDefinition, ipc2152CurrentA, ipc2152DeltaTC, ipc2152WidthMils,
  ipc2221CurrentA, ipc2221DeltaTC, ipc2221WidthMils, maximumCurrentResults, minimumWidthResults,
  temperatureRiseResults, type TraceLayer,
} from "./traceWidth";

const external: TraceLayer = "external";
const internal: TraceLayer = "internal";
const oneOz = 1.378;

describe("PCB 走线铜厚档位", () => {
  it("提供 0.5 / 1 / 2 / 3 oz 及对应厚度", () => {
    expect(COPPER_WEIGHTS.map(item => item.oz)).toEqual([0.5, 1, 2, 3]);
    expect(COPPER_WEIGHTS.map(item => item.mils)).toEqual([0.689, 1.378, 2.756, 4.134]);
    expect(copperWeightDefinition(1)).toMatchObject({micrometers: 35, mils: 1.378});
    expect(copperWeightDefinition(3).label).toContain("3 oz");
    expect(() => copperWeightDefinition(5 as 0.5)).toThrow("未知的铜厚");
  });
});

describe("IPC-2221 走线计算", () => {
  it("最小线宽：1 A、10 °C、1 oz 的参考值", () => {
    expect(ipc2221WidthMils({currentA: 1, deltaTC: 10, thicknessMils: oneOz, layer: external}))
      .toBeCloseTo(11.825835520471326, 9);
    expect(ipc2221WidthMils({currentA: 1, deltaTC: 10, thicknessMils: oneOz, layer: internal}))
      .toBeCloseTo(30.764199672661377, 9);
  });
  it("最大载流：20 mil、1 oz、10 °C 的参考值", () => {
    expect(ipc2221CurrentA({widthMils: 20, thicknessMils: oneOz, deltaTC: 10, layer: external}))
      .toBeCloseTo(1.4636716700544998, 9);
    expect(ipc2221CurrentA({widthMils: 20, thicknessMils: oneOz, deltaTC: 10, layer: internal}))
      .toBeCloseTo(0.7318358350272499, 9);
  });
  it("预计温升与两个方向互为逆运算", () => {
    expect(ipc2221DeltaTC({widthMils: 20, thicknessMils: oneOz, currentA: 1, layer: external}))
      .toBeCloseTo(4.207185548004729, 9);
    for (const layer of [external, internal]) {
      const widthMils = ipc2221WidthMils({currentA: 2.5, deltaTC: 12, thicknessMils: oneOz, layer});
      expect(ipc2221CurrentA({widthMils, thicknessMils: oneOz, deltaTC: 12, layer})).toBeCloseTo(2.5, 9);
      expect(ipc2221DeltaTC({widthMils, thicknessMils: oneOz, currentA: 2.5, layer})).toBeCloseTo(12, 9);
    }
  });
});

describe("IPC-2152 Brooks & Adam 拟合", () => {
  it("外层与公开参考值一致，且反算与正算互逆", () => {
    expect(ipc2152CurrentA({widthMils: 20, thicknessMils: oneOz, deltaTC: 10, layer: external}))
      .toBeCloseTo(1.4164291025677085, 9);
    const width = ipc2152WidthMils({currentA: 1.4164291025677085, thicknessMils: oneOz, deltaTC: 10, layer: external});
    expect(width).toBeCloseTo(20, 9);
    expect(ipc2152DeltaTC({widthMils: 20, thicknessMils: oneOz, currentA: 1.4164291025677085, layer: external}))
      .toBeCloseTo(10, 9);
  });
  it("内层按铜厚档位选择系数（1 oz 与 2 oz 参考值）", () => {
    expect(ipc2152CurrentA({widthMils: 20, thicknessMils: oneOz, deltaTC: 10, layer: internal}))
      .toBeCloseTo(1.513124408404138, 9);
    expect(ipc2152CurrentA({widthMils: 20, thicknessMils: 2.756, deltaTC: 10, layer: internal}))
      .toBeCloseTo(2.208736063285966, 9);
    expect(ipc2152DeltaTC({widthMils: 20, thicknessMils: oneOz, currentA: 1, layer: internal}))
      .toBeCloseTo(4.5523766775410275, 9);
  });
  it("IPC-2152 不再把内层固定按外层减半处理", () => {
    const outer = ipc2152CurrentA({widthMils: 20, thicknessMils: oneOz, deltaTC: 10, layer: external});
    const inner = ipc2152CurrentA({widthMils: 20, thicknessMils: oneOz, deltaTC: 10, layer: internal});
    expect(inner).toBeGreaterThan(0.5 * outer);
  });
});

describe("统一结果与单调性", () => {
  it("最小线宽为正算结果，两标准各一行", () => {
    const rows = minimumWidthResults({currentA: 1, deltaTC: 10, thicknessMils: oneOz, layer: external});
    expect(rows.map(row => row.standard)).toEqual(["ipc2221", "ipc2152"]);
    expect(rows[0].widthMm).toBeCloseTo(0.3003762222199717, 9);
    expect(rows[1].widthMm).toBeCloseTo(0.2772784783519532, 9);
    for (const row of rows) {
      expect(row.widthMm).toBeCloseTo(row.widthMils * 0.0254, 12);
      expect(row.areaMil2).toBeCloseTo(row.widthMils * row.thicknessMils, 12);
      expect(row.areaMm2).toBeCloseTo(row.areaMil2 * 0.0254 ** 2, 12);
      expect(row.currentDensityAmm2).toBeCloseTo(row.currentA / row.areaMm2, 12);
      expect(row.label.length).toBeGreaterThan(0);
    }
  });
  it("最大载流与预计温升结果可互相回算", () => {
    const currents = maximumCurrentResults({widthMils: 20, deltaTC: 10, thicknessMils: oneOz, layer: external});
    expect(currents[0].currentA).toBeCloseTo(1.4636716700544998, 9);
    expect(currents[1].currentA).toBeCloseTo(1.4164291025677085, 9);
    for (const row of currents) {
      const rise = temperatureRiseResults({widthMils: 20, currentA: row.currentA, thicknessMils: oneOz, layer: external});
      expect(rise.find(item => item.standard === row.standard)!.deltaTC).toBeCloseTo(10, 9);
    }
  });
  it("更宽、更厚、更大允许温升都会提升载流能力", () => {
    for (const standard of ["ipc2221", "ipc2152"] as const) {
      const base = maximumCurrentResults({widthMils: 20, thicknessMils: oneOz, deltaTC: 10, layer: external})
        .find(row => row.standard === standard)!.currentA;
      const wider = maximumCurrentResults({widthMils: 40, thicknessMils: oneOz, deltaTC: 10, layer: external})
        .find(row => row.standard === standard)!.currentA;
      const thicker = maximumCurrentResults({widthMils: 20, thicknessMils: 2.756, deltaTC: 10, layer: external})
        .find(row => row.standard === standard)!.currentA;
      const hotter = maximumCurrentResults({widthMils: 20, thicknessMils: oneOz, deltaTC: 40, layer: external})
        .find(row => row.standard === standard)!.currentA;
      expect(wider).toBeGreaterThan(base);
      expect(thicker).toBeGreaterThan(base);
      expect(hotter).toBeGreaterThan(base);
    }
  });
  it.each([0, -1, NaN, Infinity])("拒绝无效输入并说明字段 %s", value => {
    expect(() => minimumWidthResults({currentA: value, deltaTC: 10, thicknessMils: oneOz, layer: external})).toThrow("电流");
    expect(() => minimumWidthResults({currentA: 1, deltaTC: value, thicknessMils: oneOz, layer: external})).toThrow("允许温升");
    expect(() => maximumCurrentResults({widthMils: value, deltaTC: 10, thicknessMils: oneOz, layer: external})).toThrow("线宽");
    expect(() => maximumCurrentResults({widthMils: 20, deltaTC: 10, thicknessMils: value, layer: external})).toThrow("铜厚");
    expect(() => temperatureRiseResults({widthMils: 20, currentA: value, thicknessMils: oneOz, layer: external})).toThrow("电流");
  });
  it("拒绝未知层别", () => {
    expect(() => minimumWidthResults({currentA: 1, deltaTC: 10, thicknessMils: oneOz, layer: "inner" as TraceLayer}))
      .toThrow("层别");
  });
});
