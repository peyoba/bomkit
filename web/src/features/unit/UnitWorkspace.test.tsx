import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { UnitWorkspace } from "../../pages/UnitWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("英制与公制尺寸转换器界面", () => {
  it("默认 1 英寸即时换算，表格列出全部长度单位与分数英寸", () => {
    render(<UnitWorkspace />);
    expect(screen.getByRole("heading", {name: "英制与公制尺寸转换器", level: 1})).not.toBeNull();
    expect(screen.queryByLabelText("BOM 文件")).toBeNull();
    const convert = region("长度双向换算");
    expect(convert.getByRole("status").textContent).toContain("1 in = 25.4 mm = 1 in");
    const table = convert.getByRole("table");
    expect(table.textContent).toContain("25.4 mm");
    expect(table.textContent).toContain("1000 mil");
    expect(table.textContent).toContain("分数英寸");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(7);
  });
  it("切换输入单位与数值后实时更新，并接受负数与 0", () => {
    render(<UnitWorkspace />);
    const convert = region("长度双向换算");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "mm"}});
    fireEvent.change(convert.getByLabelText("输入数值"), {target: {value: "25.4"}});
    expect(convert.getByRole("status").textContent).toContain("25.4 mm = 25.4 mm = 1 in");
    expect(convert.getByRole("table").textContent).toContain("1 in");
    fireEvent.change(convert.getByLabelText("输入数值"), {target: {value: "-1"}});
    expect(convert.getByRole("status").textContent).toContain("-1 mm = -1 mm");
    expect(convert.getByRole("table").textContent).toContain("-0.039370079 in");
    fireEvent.change(convert.getByLabelText("输入数值"), {target: {value: "0"}});
    expect(convert.getByRole("status").textContent).toContain("0 mm = 0 mm = 0 in");
    expect(convert.getByRole("table").textContent).toContain("0 in");
  });
  it("空白输入不报错，非法数值显示错误并隐藏表格", () => {
    render(<UnitWorkspace />);
    const convert = region("长度双向换算");
    fireEvent.change(convert.getByLabelText("输入数值"), {target: {value: ""}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("status").textContent).toContain("输入数值");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("输入数值"), {target: {value: "abc"}});
    expect(convert.getByRole("alert").textContent).toContain("有效的数字");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("输入数值"), {target: {value: "10"}});
    expect(convert.getByRole("table")).not.toBeNull();
    expect(convert.queryByRole("alert")).toBeNull();
  });
  it("分数英寸换算支持负数与错误提示", () => {
    render(<UnitWorkspace />);
    const fraction = region("分数英寸换算");
    expect(fraction.getByRole("status").textContent).toContain("3/8 in = 0.375 in = 9.525 mm = 375 mil");
    fireEvent.change(fraction.getByLabelText("分子"), {target: {value: "5"}});
    fireEvent.change(fraction.getByLabelText("分母"), {target: {value: "16"}});
    expect(fraction.getByRole("status").textContent).toContain("5/16 in = 0.3125 in = 7.9375 mm = 312.5 mil");
    fireEvent.change(fraction.getByLabelText("分子"), {target: {value: "-1"}});
    fireEvent.change(fraction.getByLabelText("分母"), {target: {value: "2"}});
    expect(fraction.getByRole("status").textContent).toContain("-1/2 in = -0.5 in = -12.7 mm");
    fireEvent.change(fraction.getByLabelText("分母"), {target: {value: "0"}});
    expect(fraction.getByRole("alert").textContent).toContain("大于 0");
    fireEvent.change(fraction.getByLabelText("分子"), {target: {value: "1.5"}});
    fireEvent.change(fraction.getByLabelText("分母"), {target: {value: "8"}});
    expect(fraction.getByRole("alert").textContent).toContain("整数");
    expect(fraction.getByRole("status").textContent).not.toContain("in =");
  });
  it("隐藏时不占用 main-content 锚点，速查表与换算结果一致", () => {
    const {unmount} = render(<UnitWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
    unmount();
    render(<UnitWorkspace />);
    const reference = region("常用 PCB 线宽速查");
    expect(reference.getByRole("table").textContent).toContain("10 mil");
    expect(reference.getByRole("table").textContent).toContain("0.254 mm");
  });
});
