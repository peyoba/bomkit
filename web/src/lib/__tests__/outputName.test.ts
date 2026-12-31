import { describe, expect, it } from "vitest";
import { defaultOutputBaseName, defaultOutputName } from "../outputName";

const day = new Date(2026, 11, 31, 9, 30); // 2026-12-31

describe("默认下载文件名：<PCBA型号>-BOM清单-<YYYYMMDD>.xlsx", () => {
  it("PCBA 型号 + 当天日期", () => {
    expect(defaultOutputName("GW-A223-WK-01-V1.0", "任意输入名", day))
      .toBe("GW-A223-WK-01-V1.0-BOM清单-20261231.xlsx");
  });

  it("PCBA 型号为空时退回输入文件名，都为空时用 BOM清单-日期", () => {
    expect(defaultOutputName("", "旧板BOM", day)).toBe("旧板BOM-BOM清单-20261231.xlsx");
    expect(defaultOutputName("", "", day)).toBe("BOM清单-20261231.xlsx");
  });

  it("去掉文件名非法字符并裁掉首尾空格/点（与 Python 侧规则一致）", () => {
    expect(defaultOutputName('GW/A223:01*?" "V1.0".', "", day))
      .toBe("GW_A223_01_ _V1.0_-BOM清单-20261231.xlsx");
  });

  it("占位用的基础名不带 .xlsx", () => {
    expect(defaultOutputBaseName("GW-A223-WK-01-V1.0", "", day)).toBe("GW-A223-WK-01-V1.0-BOM清单-20261231");
  });
});
