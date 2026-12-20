import { describe, expect, it } from "vitest";
import {
  ANGLE_UNITS, INVERSE_FUNCTIONS, SPECIAL_ANGLES_DEG, formatAngleDegrees, formatAngleRadians,
  formatTrigValue, fromRadians, inverseTrig, toRadians, trigValues,
} from "./trigCalculator";

describe("三角函数计算", () => {
  it("30°、45°、60° 的 sin/cos/tan 值", () => {
    const thirty = trigValues(30, "deg");
    expect(thirty.radians).toBeCloseTo(Math.PI / 6, 12);
    expect(formatTrigValue(thirty.sin)).toBe("0.5");
    expect(formatTrigValue(thirty.cos)).toBe("0.8660254");
    expect(formatTrigValue(thirty.tan)).toBe("0.57735027");
    const fortyFive = trigValues(45, "deg");
    expect(formatTrigValue(fortyFive.sin)).toBe("0.70710678");
    expect(formatTrigValue(fortyFive.cos)).toBe("0.70710678");
    expect(formatTrigValue(fortyFive.tan)).toBe("1");
    const sixty = trigValues(60, "deg");
    expect(formatTrigValue(sixty.sin)).toBe("0.8660254");
    expect(formatTrigValue(sixty.cos)).toBe("0.5");
    expect(formatTrigValue(sixty.tan)).toBe("1.7320508");
    expect(formatAngleDegrees(thirty.degrees)).toBe("30°");
    expect(formatAngleRadians(thirty.radians)).toBe("0.52359878 rad");
  });
  it("0°、90°、180° 与 270° 的边界：tan 在 cos ≈ 0 时无定义", () => {
    const zero = trigValues(0, "deg");
    expect([zero.sin, zero.cos, zero.tan]).toEqual([0, 1, 0]);
    const ninety = trigValues(90, "deg");
    expect(ninety.sin).toBe(1);
    expect(ninety.cos).toBe(0);
    expect(ninety.tan).toBeNull();
    expect(formatTrigValue(ninety.tan)).toBe("无定义");
    const oneEighty = trigValues(180, "deg");
    expect(oneEighty.sin).toBe(0);
    expect(oneEighty.cos).toBe(-1);
    expect(oneEighty.tan).toBe(0);
    const twoSeventy = trigValues(270, "deg");
    expect(twoSeventy.cos).toBe(0);
    expect(twoSeventy.tan).toBeNull();
  });
  it("负角与弧度输入", () => {
    const negative = trigValues(-30, "deg");
    expect(formatTrigValue(negative.sin)).toBe("-0.5");
    expect(formatTrigValue(negative.tan)).toBe("-0.57735027");
    const rad = trigValues(Math.PI / 6, "rad");
    expect(formatAngleDegrees(rad.degrees)).toBe("30°");
    expect(formatTrigValue(rad.sin)).toBe("0.5");
    expect(toRadians(180, "deg")).toBeCloseTo(Math.PI, 12);
    expect(fromRadians(Math.PI, "deg")).toBeCloseTo(180, 12);
    expect(toRadians(1, "rad")).toBe(1);
    expect(fromRadians(1, "rad")).toBe(1);
  });
  it("反三角函数 asin/acos/atan 输出度与弧度", () => {
    const asin = inverseTrig("asin", 0.5);
    expect(formatAngleDegrees(asin.degrees)).toBe("30°");
    expect(formatAngleRadians(asin.radians)).toBe("0.52359878 rad");
    expect(formatAngleDegrees(inverseTrig("acos", 0.5).degrees)).toBe("60°");
    expect(formatAngleDegrees(inverseTrig("atan", 1).degrees)).toBe("45°");
    expect(formatAngleDegrees(inverseTrig("asin", 1).degrees)).toBe("90°");
    expect(formatAngleDegrees(inverseTrig("acos", -1).degrees)).toBe("180°");
    expect(formatAngleDegrees(inverseTrig("asin", -1).degrees)).toBe("-90°");
    expect(formatAngleDegrees(inverseTrig("atan", 0).degrees)).toBe("0°");
    expect(formatAngleDegrees(inverseTrig("atan", -1).degrees)).toBe("-45°");
  });
  it("反三角函数定义域与非法输入", () => {
    expect(() => inverseTrig("asin", 1.1)).toThrow("[-1, 1]");
    expect(() => inverseTrig("acos", -1.1)).toThrow("[-1, 1]");
    expect(() => inverseTrig("atan", Number.NaN)).toThrow("有效的数字");
    expect(() => inverseTrig("bad" as never, 0.5)).toThrow("未知反三角函数");
    expect(() => trigValues(Number.POSITIVE_INFINITY, "deg")).toThrow("有效的数字");
    expect(() => toRadians(1, "bad" as never)).toThrow("未知角度单位");
    expect(() => fromRadians(1, "bad" as never)).toThrow("未知角度单位");
  });
  it("特殊角列表与选项定义", () => {
    expect(SPECIAL_ANGLES_DEG).toEqual([0, 30, 45, 60, 90, 180]);
    expect(ANGLE_UNITS.map(unit => unit.value)).toEqual(["deg", "rad"]);
    expect(INVERSE_FUNCTIONS.map(fn => fn.value)).toEqual(["asin", "acos", "atan"]);
    const ninety = trigValues(90, "deg");
    expect(formatTrigValue(ninety.tan)).toBe("无定义");
  });
});
