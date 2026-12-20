import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { PowerWorkspace } from "../../pages/PowerWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("W、dBW 与 dBm 转换计算器界面", () => {
  it("默认 1 W 实时换算，表格列出全部功率单位", () => {
    render(<PowerWorkspace />);
    expect(screen.getByRole("heading", {name: "W、dBW 与 dBm 转换计算器", level: 1})).not.toBeNull();
    const convert = region("功率单位换算");
    expect((convert.getByLabelText("功率数值") as HTMLInputElement).value).toBe("1");
    expect((convert.getByLabelText("输入单位") as HTMLSelectElement).value).toBe("w");
    expect(convert.getByRole("status").textContent).toContain("1 W = 1000 mW = 0 dBW = 30 dBm");
    const rows = within(convert.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect(rows[1].textContent).toBe("瓦（W）1 W");
    expect(rows[2].textContent).toBe("毫瓦（mW）1000 mW");
    expect(rows[3].textContent).toBe("分贝瓦（dBW）0 dBW");
    expect(rows[4].textContent).toBe("分贝毫瓦（dBm）30 dBm");
  });
  it("切换输入单位与数值后实时更新，支持负 dB 值", () => {
    render(<PowerWorkspace />);
    const convert = region("功率单位换算");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "dbm"}});
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "0"}});
    expect(convert.getByRole("status").textContent).toContain("0.001 W = 1 mW = -30 dBW = 0 dBm");
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "-10"}});
    expect(convert.getByRole("status").textContent).toContain("0.0001 W = 0.1 mW = -40 dBW = -10 dBm");
    expect(convert.getByRole("table").textContent).toContain("-40 dBW");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "dbw"}});
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "-40"}});
    expect(convert.getByRole("status").textContent).toContain("0.0001 W = 0.1 mW = -40 dBW = -10 dBm");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "w"}});
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "0.5"}});
    expect(convert.getByRole("status").textContent).toContain("0.5 W = 500 mW = -3.0103 dBW = 26.9897 dBm");
  });
  it("W / mW 拒绝 0 与负数，非法输入隐藏表格并可恢复", () => {
    render(<PowerWorkspace />);
    const convert = region("功率单位换算");
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "0"}});
    expect(convert.getByRole("alert").textContent).toContain("大于 0");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "-1"}});
    expect(convert.getByRole("alert").textContent).toContain("大于 0");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "mw"}});
    expect(convert.getByRole("alert").textContent).toContain("大于 0");
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "100"}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("status").textContent).toContain("0.1 W = 100 mW = -10 dBW = 20 dBm");
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "abc"}});
    expect(convert.getByRole("alert").textContent).toContain("有效的数字");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: ""}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("status").textContent).toContain("输入功率数值");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "1"}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("table")).not.toBeNull();
    expect(convert.getByRole("status").textContent).toContain("0.001 W = 1 mW = -30 dBW = 0 dBm");
  });
  it("超大 dB 值显示范围错误，参考表仍保留", () => {
    render(<PowerWorkspace />);
    const convert = region("功率单位换算");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "dbm"}});
    fireEvent.change(convert.getByLabelText("功率数值"), {target: {value: "4000"}});
    expect(convert.getByRole("alert").textContent).toContain("超出可换算范围");
    expect(convert.queryByRole("table")).toBeNull();
    expect(region("常用功率参考").getByRole("table").textContent).toContain("0 dBm");
  });
  it("常用功率参考表与换算结果一致", () => {
    render(<PowerWorkspace />);
    const reference = region("常用功率参考");
    const rows = within(reference.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(8);
    expect(rows[1].textContent).toBe("-30 dBm-60 dBW0.001 mW0.000001 W");
    expect(rows[3].textContent).toBe("0 dBm-30 dBW1 mW0.001 W");
    expect(rows[6].textContent).toBe("30 dBm0 dBW1000 mW1 W");
    expect(rows[7].textContent).toBe("40 dBm10 dBW10000 mW10 W");
  });
  it("隐藏时不占用 main-content 锚点", () => {
    render(<PowerWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
  });
});
