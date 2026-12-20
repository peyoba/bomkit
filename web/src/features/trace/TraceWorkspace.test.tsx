import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { TraceWorkspace } from "../../pages/TraceWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("PCB 走线线宽与电流计算器界面", () => {
  it("默认不展示伪造结果，两个表单相互独立", () => {
    render(<TraceWorkspace />);
    expect(screen.getByRole("heading", {name: "PCB 走线线宽与电流计算器", level: 1})).not.toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(region("计算结果").getByRole("status").textContent).toContain("填写参数");
    const forward = region("最小线宽计算");
    expect((forward.getByLabelText("电流") as HTMLInputElement).value).toBe("1");
    const reverse = region("反向核算");
    expect((reverse.getByLabelText("线宽") as HTMLInputElement).value).toBe("0.3");
  });
  it("正向计算同时给出 IPC-2221 与 IPC-2152 结果和摘要", () => {
    render(<TraceWorkspace />);
    fireEvent.click(region("最小线宽计算").getByRole("button", {name: "计算最小线宽"}));
    const result = region("计算结果");
    expect(result.getByRole("status").textContent).toContain("电流 1 A · 允许温升 10 °C · 铜厚 1 oz（35 µm） · 外层");
    const table = result.getByRole("table");
    expect(table.textContent).toContain("最小线宽 / mm");
    expect(table.textContent).toContain("最小线宽 / mil");
    expect(table.textContent).toContain("IPC-2221");
    expect(table.textContent).toContain("IPC-2152 · Brooks & Adam 拟合");
    const rows = result.getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getAllByRole("cell")[1].textContent).toBe("0.30038");
    expect(within(rows[2]).getAllByRole("cell")[1].textContent).toBe("0.27728");
    fireEvent.change(region("最小线宽计算").getByLabelText("层别"), {target: {value: "internal"}});
    fireEvent.change(region("最小线宽计算").getByLabelText("铜厚"), {target: {value: "2"}});
    fireEvent.click(region("最小线宽计算").getByRole("button", {name: "计算最小线宽"}));
    expect(region("计算结果").getByRole("status").textContent).toContain("铜厚 2 oz（70 µm） · 内层");
    expect(region("计算结果").queryByRole("alert")).toBeNull();
  });
  it("反向核算支持最大载流与预计温升，并按单位换算线宽", () => {
    render(<TraceWorkspace />);
    const reverse = region("反向核算");
    fireEvent.click(reverse.getByRole("button", {name: "反向计算"}));
    const result = region("计算结果");
    expect(result.getByRole("status").textContent).toContain("最大载流");
    expect(result.getByRole("status").textContent).toContain("线宽 0.3 mm（11.811 mil）");
    expect(result.getByRole("table").textContent).toContain("最大载流 / A");
    expect(result.getByRole("table").textContent).toContain("电流密度 / (A/mm²)");
    expect(result.getAllByRole("row")).toHaveLength(3);

    fireEvent.change(reverse.getByLabelText("反算项目"), {target: {value: "rise"}});
    expect(reverse.queryByLabelText("允许温升")).toBeNull();
    expect(reverse.getByLabelText("电流")).not.toBeNull();
    fireEvent.change(reverse.getByLabelText("线宽"), {target: {value: "20"}});
    fireEvent.change(reverse.getByLabelText("线宽单位"), {target: {value: "mil"}});
    fireEvent.change(reverse.getByLabelText("电流"), {target: {value: "1.4164291025677085"}});
    fireEvent.click(reverse.getByRole("button", {name: "反向计算"}));
    expect(result.getByRole("status").textContent).toContain("预计温升");
    expect(result.getByRole("status").textContent).toContain("线宽 0.508 mm（20 mil）");
    expect(result.getByRole("table").textContent).toContain("预计温升 / °C");
    const rows = result.getAllByRole("row");
    expect(within(rows[1]).getAllByRole("cell")[1].textContent).not.toBe("10");
    expect(within(rows[2]).getAllByRole("cell")[1].textContent).toBe("10");
  });
  it("无效输入显示错误并清空结果，清空按钮只清结果", () => {
    render(<TraceWorkspace />);
    const forward = region("最小线宽计算");
    fireEvent.click(forward.getByRole("button", {name: "计算最小线宽"}));
    expect(screen.getByRole("table")).not.toBeNull();
    fireEvent.change(forward.getByLabelText("电流"), {target: {value: "0"}});
    fireEvent.click(forward.getByRole("button", {name: "计算最小线宽"}));
    expect(region("计算结果").getByRole("alert").textContent).toContain("电流");
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.change(forward.getByLabelText("电流"), {target: {value: "2"}});
    fireEvent.click(forward.getByRole("button", {name: "计算最小线宽"}));
    expect(screen.getByRole("table")).not.toBeNull();
    fireEvent.click(region("计算结果").getByRole("button", {name: "清空结果"}));
    expect(screen.queryByRole("table")).toBeNull();
    expect((forward.getByLabelText("电流") as HTMLInputElement).value).toBe("2");
    expect(region("计算结果").queryByRole("alert")).toBeNull();
  });
  it("隐藏时不占用 main-content 锚点", () => {
    render(<TraceWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
  });
});
