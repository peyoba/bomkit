import { describe, expect, it } from "vitest";
import {
  COPPER_RESISTIVITY_OHM_M, MM_PER_MIL, UM_PER_MIL, VIA_MODELS, VIA_MODES, formatArea,
  formatCurrentA, formatCurrentDensity, formatDeltaTC, formatHoleDiameter, formatLength,
  formatPlating, formatPower, formatResistance, formatVoltage, forwardViaResult, lengthToMils,
  mmFromMils, platingToMils, reverseViaResult, umFromMils, viaAreaMm2, viaBarrelAreaMil2,
  viaCurrentA, viaDeltaTC, viaResistanceOhms,
} from "./viaCurrent";

describe("PCB 过孔载流计算", () => {
  it("0.3 mm 成品孔、25 µm 镀铜的孔壁截面积与直流电阻", () => {
    const diameterMils = lengthToMils(0.3, "mm");
    const platingMils = platingToMils(25, "um");
    expect(diameterMils).toBeCloseTo(11.811023622, 9);
    expect(platingMils).toBeCloseTo(0.9842519685, 9);
    const areaMil2 = viaBarrelAreaMil2(diameterMils, platingMils);
    expect(areaMil2).toBeCloseTo(39.56451161, 9);
    expect(viaAreaMm2(areaMil2)).toBeCloseTo(0.0255254403, 10);
    expect(viaResistanceOhms(areaMil2, lengthToMils(1.6, "mm"))).toBeCloseTo(1.080647372e-3, 12);
    expect(COPPER_RESISTIVITY_OHM_M).toBe(1.724e-8);
    expect(MM_PER_MIL).toBe(0.0254);
    expect(UM_PER_MIL).toBe(25.4);
  });
  it("正向：10 °C 温升下内层与外层最大载流，以及多孔并联", () => {
    const geometry = {
      holeDiameterMils: lengthToMils(0.3, "mm"),
      platingMils: platingToMils(25, "um"),
      lengthMils: lengthToMils(1.6, "mm"),
      count: 1,
      model: "internal" as const,
      deltaTC: 10,
    };
    const internal = forwardViaResult(geometry);
    expect(internal.currentPerViaA).toBeCloseTo(0.9511695821, 9);
    expect(internal.totalCurrentA).toBeCloseTo(0.9511695821, 9);
    expect(internal.currentDensityAmm2).toBeCloseTo(37.2638, 3);
    expect(internal.voltageDropV).toBeCloseTo(1.02787891e-3, 12);
    expect(internal.powerW).toBeCloseTo(0.9776871528136717e-3, 12);
    const external = forwardViaResult({...geometry, model: "external"});
    expect(external.currentPerViaA).toBeCloseTo(1.902339164, 9);
    expect(external.totalCurrentA).toBeCloseTo(1.902339164, 9);
    const parallel = forwardViaResult({...geometry, count: 4});
    expect(parallel.currentPerViaA).toBeCloseTo(internal.currentPerViaA, 12);
    expect(parallel.totalCurrentA).toBeCloseTo(internal.currentPerViaA * 4, 9);
    expect(parallel.singleResistanceOhms).toBeCloseTo(internal.singleResistanceOhms, 12);
    expect(parallel.totalResistanceOhms).toBeCloseTo(internal.singleResistanceOhms / 4, 12);
    expect(parallel.voltageDropV).toBeCloseTo(internal.voltageDropV, 12);
    expect(parallel.powerW).toBeCloseTo(internal.powerW * 4, 12);
  });
  it("反向：总电流换算单孔电流与预计温升", () => {
    const geometry = {
      holeDiameterMils: lengthToMils(0.3, "mm"),
      platingMils: platingToMils(25, "um"),
      lengthMils: lengthToMils(1.6, "mm"),
      count: 1,
      model: "internal" as const,
    };
    const oneAmp = reverseViaResult({...geometry, currentA: 1});
    expect(oneAmp.currentPerViaA).toBe(1);
    expect(oneAmp.deltaTC).toBeCloseTo(11.205, 3);
    expect(oneAmp.voltageDropV).toBeCloseTo(1.080647372e-3, 12);
    expect(oneAmp.powerW).toBeCloseTo(1.080647372e-3, 12);
    const twoAmp = reverseViaResult({...geometry, currentA: 2});
    expect(twoAmp.deltaTC).toBeCloseTo(54.1468, 3);
    const externalTwoAmp = reverseViaResult({...geometry, currentA: 2, model: "external"});
    expect(externalTwoAmp.deltaTC).toBeCloseTo(oneAmp.deltaTC, 9);
    const parallel = reverseViaResult({...geometry, count: 4, currentA: 1});
    expect(parallel.currentPerViaA).toBe(0.25);
    expect(parallel.deltaTC).toBeCloseTo(0.47984, 4);
  });
  it("正向与反向温升互为逆运算", () => {
    const areaMil2 = viaBarrelAreaMil2(lengthToMils(0.3, "mm"), platingToMils(25, "um"));
    for (const model of ["internal", "external"] as const) {
      for (const current of [0.2, 1, 2.5]) {
        const rise = viaDeltaTC(areaMil2, current, model);
        expect(viaCurrentA(areaMil2, rise, model)).toBeCloseTo(current, 9);
      }
    }
  });
  it("长度与镀铜单位换算支持 mm/mil 与 µm/mil", () => {
    expect(lengthToMils(1.6, "mm")).toBeCloseTo(62.99212598, 8);
    expect(lengthToMils(62.99212598, "mil")).toBeCloseTo(62.99212598, 8);
    expect(platingToMils(25, "um")).toBeCloseTo(0.9842519685, 9);
    expect(platingToMils(1, "mil")).toBe(1);
    expect(mmFromMils(11.811023622)).toBeCloseTo(0.3, 9);
    expect(umFromMils(0.9842519685)).toBeCloseTo(25, 9);
  });
  it("模型与模式定义完整", () => {
    expect(VIA_MODELS.map(model => model.model)).toEqual(["internal", "external"]);
    expect(VIA_MODELS[0].k).toBe(0.024);
    expect(VIA_MODELS[1].k).toBe(0.048);
    expect(VIA_MODES.map(mode => mode.value)).toEqual(["forward", "reverse"]);
  });
  it("非法几何、数量、单位与溢出给出错误", () => {
    const base = {
      holeDiameterMils: lengthToMils(0.3, "mm"),
      platingMils: platingToMils(25, "um"),
      lengthMils: lengthToMils(1.6, "mm"),
      count: 1,
      model: "internal" as const,
    };
    expect(() => viaBarrelAreaMil2(0, 1)).toThrow("成品孔径必须大于 0");
    expect(() => viaBarrelAreaMil2(1, -1)).toThrow("镀铜厚度必须大于 0");
    expect(() => viaCurrentA(40, 0, "internal")).toThrow("允许温升必须大于 0");
    expect(() => viaDeltaTC(40, 0, "internal")).toThrow("电流必须大于 0");
    expect(() => viaResistanceOhms(40, 0)).toThrow("过孔长度必须大于 0");
    expect(() => forwardViaResult({...base, deltaTC: 10, count: 0})).toThrow("过孔数量必须是大于或等于 1 的整数");
    expect(() => forwardViaResult({...base, deltaTC: 10, count: 1.5})).toThrow("过孔数量必须是大于或等于 1 的整数");
    expect(() => forwardViaResult({...base, deltaTC: 10, model: "bad" as never})).toThrow("未知的过孔计算模型");
    expect(() => lengthToMils(1, "bad" as never)).toThrow("未知长度单位");
    expect(() => platingToMils(1, "bad" as never)).toThrow("未知镀铜单位");
    expect(() => reverseViaResult({...base, currentA: 1e308})).toThrow("温升超出可计算范围");
  });
  it("结果格式化覆盖面积、电流、电阻、压降、功耗与温升", () => {
    const areaMil2 = 39.56451161;
    expect(formatArea(areaMil2)).toBe("39.565 mil²（0.025525 mm²）");
    expect(formatCurrentA(0.951169582)).toBe("0.95117 A");
    expect(formatResistance(1.080647372e-3)).toBe("1.0806 mΩ");
    expect(formatVoltage(1.02787891e-3)).toBe("1.0279 mV");
    expect(formatPower(0.97768715e-3)).toBe("0.97769 mW");
    expect(formatDeltaTC(11.205)).toBe("11.205 °C");
    expect(formatCurrentDensity(37.264)).toBe("37.264 A/mm²");
    expect(formatHoleDiameter(0.3)).toBe("0.3 mm");
    expect(formatPlating(25)).toBe("25 µm");
    expect(formatLength(1.6)).toBe("1.6 mm");
  });
});
