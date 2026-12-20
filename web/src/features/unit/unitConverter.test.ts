import { describe, expect, it } from "vitest";
import {
  convertLength, formatLength, formatFractionInch, fractionToInch, toFractionInch,
  LENGTH_UNITS, COMMON_MIL_WIDTHS,
} from "./unitConverter";

const close = (actual: number, expected: number, tolerance = 1e-9) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance * Math.max(1, Math.abs(expected)));

describe("英制与公制长度换算核心", () => {
  it("只包含长度单位，并使用精确换算系数", () => {
    expect(LENGTH_UNITS.map(unit => unit.unit)).toEqual(["mm", "cm", "m", "um", "mil", "inch"]);
    expect(convertLength(1, "inch", "mm")).toBe(25.4);
    expect(convertLength(1, "mil", "mm")).toBe(0.0254);
    expect(convertLength(1000, "mil", "inch")).toBeCloseTo(1, 12);
    expect(convertLength(1, "um", "mm")).toBe(0.001);
    expect(convertLength(1, "m", "inch")).toBeCloseTo(39.37007874015748, 12);
  });
  it("往返换算回到原值", () => {
    for (const value of [0, 1, 0.3, 3.14159, -12.7, 1e-6, 123456.789]) {
      for (const from of LENGTH_UNITS) {
        for (const to of LENGTH_UNITS) {
          close(convertLength(convertLength(value, from.unit, to.unit), to.unit, from.unit), value);
        }
      }
    }
  });
  it("展示去掉浮点尾差并保留有效数字", () => {
    expect(formatLength(convertLength(0.3, "inch", "mm"))).toBe("7.62");
    expect(formatLength(convertLength(1, "inch", "mm"))).toBe("25.4");
    expect(formatLength(convertLength(1, "mil", "mm"))).toBe("0.0254");
    expect(formatLength(convertLength(25.4, "mm", "inch"))).toBe("1");
    expect(formatLength(0)).toBe("0");
    expect(formatLength(-convertLength(3, "mil", "mm"))).toBe("-0.0762");
  });
  it("常用 PCB 线宽速查全部是正数且换算一致", () => {
    expect(COMMON_MIL_WIDTHS).toEqual([4, 5, 6, 8, 10, 12, 15, 20]);
    for (const mil of COMMON_MIL_WIDTHS) {
      expect(convertLength(mil, "mil", "mm")).toBeCloseTo(mil * 0.0254, 12);
    }
  });
  it("拒绝非有限数值", () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(() => convertLength(value, "mm", "inch")).toThrow("无效");
    }
  });
});

describe("分数英寸换算", () => {
  it("先约分再给出最接近的分数", () => {
    expect(toFractionInch(0.5)).toMatchObject({negative: false, whole: 0, numerator: 1, denominator: 2, exact: true});
    expect(toFractionInch(0.375)).toMatchObject({whole: 0, numerator: 3, denominator: 8, exact: true});
    expect(toFractionInch(0.03125)).toMatchObject({numerator: 1, denominator: 32, exact: true});
    expect(toFractionInch(1.5)).toMatchObject({whole: 1, numerator: 1, denominator: 2, exact: true});
    expect(toFractionInch(2)).toMatchObject({whole: 2, numerator: 0, denominator: 1, exact: true});
  });
  it("进位与负数处理", () => {
    expect(toFractionInch(0.999)).toMatchObject({whole: 1, numerator: 0, denominator: 1, exact: false});
    expect(toFractionInch(-0.5)).toMatchObject({negative: true, whole: 0, numerator: 1, denominator: 2});
    expect(formatFractionInch(toFractionInch(0))).toBe("0 in");
    expect(formatFractionInch(toFractionInch(0.5))).toBe("1/2 in");
    expect(formatFractionInch(toFractionInch(1.5))).toBe("1 1/2 in");
    expect(formatFractionInch(toFractionInch(-1.25))).toBe("-1 1/4 in");
  });
  it("1/64 近似保留原始小数且标注非精确", () => {
    const fraction = toFractionInch(0.3);
    expect(fraction).toMatchObject({whole: 0, numerator: 19, denominator: 64, exact: false});
    expect(fraction.decimal).toBe(0.3);
  });
  it("支持自定义最大分母", () => {
    expect(toFractionInch(0.3, 16)).toMatchObject({numerator: 5, denominator: 16, exact: false});
    expect(() => toFractionInch(1, 0)).toThrow("分母");
    expect(() => toFractionInch(NaN)).toThrow("无效");
  });
  it("分数转小数并校验输入", () => {
    expect(fractionToInch(3, 8)).toBe(0.375);
    expect(fractionToInch(-1, 4)).toBe(-0.25);
    expect(fractionToInch(0, 64)).toBe(0);
    expect(() => fractionToInch(1, 0)).toThrow("大于 0");
    expect(() => fractionToInch(1, -8)).toThrow("大于 0");
    expect(() => fractionToInch(1.5, 8)).toThrow("整数");
    expect(() => fractionToInch(1, 2.5)).toThrow("整数");
  });
});
