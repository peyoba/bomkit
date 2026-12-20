import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { TrigWorkspace } from "../../pages/TrigWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("三角函数计算器界面", () => {
  it("默认 30° 计算 sin、cos、tan 与弧度", () => {
    render(<TrigWorkspace />);
    expect(screen.getByRole("heading", {name: "三角函数计算器", level: 1})).not.toBeNull();
    const form = region("三角函数计算");
    const result = region("三角函数结果");
    expect((form.getByLabelText("计算类型") as HTMLSelectElement).value).toBe("trig");
    expect((form.getByLabelText("角度") as HTMLInputElement).value).toBe("30");
    expect((form.getByLabelText("角度单位") as HTMLSelectElement).value).toBe("deg");
    expect(form.getByRole("status").textContent)
      .toContain("30° = 0.52359878 rad · sin 0.5 · cos 0.8660254 · tan 0.57735027");
    const rows = within(result.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(6);
    expect(rows[1].textContent).toBe("角度（度）30°");
    expect(rows[2].textContent).toBe("角度（弧度）0.52359878 rad");
    expect(rows[3].textContent).toBe("sin θ0.5");
    expect(rows[4].textContent).toBe("cos θ0.8660254");
    expect(rows[5].textContent).toBe("tan θ0.57735027");
  });
  it("90° 与 270° 的 tan 无定义，180° 输出 0 / -1 / 0", () => {
    render(<TrigWorkspace />);
    const form = region("三角函数计算");
    const result = region("三角函数结果");
    fireEvent.change(form.getByLabelText("角度"), {target: {value: "90"}});
    expect(form.getByRole("status").textContent).toContain("sin 1 · cos 0 · tan 无定义");
    expect(result.getByRole("table").textContent).toContain("tan θ无定义");
    fireEvent.change(form.getByLabelText("角度"), {target: {value: "270"}});
    expect(result.getByRole("table").textContent).toContain("cos θ0");
    expect(result.getByRole("table").textContent).toContain("tan θ无定义");
    fireEvent.change(form.getByLabelText("角度"), {target: {value: "180"}});
    expect(form.getByRole("status").textContent).toContain("180° = 3.1415927 rad · sin 0 · cos -1 · tan 0");
  });
  it("弧度输入与负角度", () => {
    render(<TrigWorkspace />);
    const form = region("三角函数计算");
    fireEvent.change(form.getByLabelText("角度单位"), {target: {value: "rad"}});
    fireEvent.change(form.getByLabelText("角度"), {target: {value: "0.5235987756"}});
    expect(form.getByRole("status").textContent).toContain("30° = 0.52359878 rad · sin 0.5");
    fireEvent.change(form.getByLabelText("角度单位"), {target: {value: "deg"}});
    fireEvent.change(form.getByLabelText("角度"), {target: {value: "-30"}});
    expect(form.getByRole("status").textContent).toContain("-30° = -0.52359878 rad · sin -0.5 · cos 0.8660254 · tan -0.57735027");
  });
  it("反三角函数模式：asin/acos/atan 输出度与弧度", () => {
    render(<TrigWorkspace />);
    const form = region("三角函数计算");
    const result = region("三角函数结果");
    fireEvent.change(form.getByLabelText("计算类型"), {target: {value: "inverse"}});
    expect(form.queryByLabelText("角度")).toBeNull();
    expect((form.getByLabelText("反三角函数") as HTMLSelectElement).value).toBe("asin");
    expect((form.getByLabelText("输入值") as HTMLInputElement).value).toBe("0.5");
    expect(form.getByRole("status").textContent).toContain("asin(0.5) = 30° = 0.52359878 rad");
    const rows = within(result.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect(rows[1].textContent).toBe("函数asin");
    expect(rows[2].textContent).toBe("输入值0.5");
    expect(rows[3].textContent).toBe("角度（度）30°");
    expect(rows[4].textContent).toBe("角度（弧度）0.52359878 rad");
    fireEvent.change(form.getByLabelText("反三角函数"), {target: {value: "acos"}});
    expect(form.getByRole("status").textContent).toContain("acos(0.5) = 60° = 1.0471976 rad");
    fireEvent.change(form.getByLabelText("反三角函数"), {target: {value: "atan"}});
    fireEvent.change(form.getByLabelText("输入值"), {target: {value: "1"}});
    expect(form.getByRole("status").textContent).toContain("atan(1) = 45° = 0.78539816 rad");
  });
  it("定义域、非法输入与空白状态", () => {
    render(<TrigWorkspace />);
    const form = region("三角函数计算");
    const result = region("三角函数结果");
    fireEvent.change(form.getByLabelText("角度"), {target: {value: "abc"}});
    expect(form.getByRole("alert").textContent).toContain("有效的数字");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("角度"), {target: {value: ""}});
    expect(form.queryByRole("alert")).toBeNull();
    expect(form.getByRole("status").textContent).toContain("输入角度或数值");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("角度"), {target: {value: "30"}});
    expect(result.getByRole("table")).not.toBeNull();
    fireEvent.change(form.getByLabelText("计算类型"), {target: {value: "inverse"}});
    fireEvent.change(form.getByLabelText("输入值"), {target: {value: "1.1"}});
    expect(form.getByRole("alert").textContent).toContain("[-1, 1]");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("反三角函数"), {target: {value: "atan"}});
    expect(result.getByRole("table")).not.toBeNull();
    fireEvent.change(form.getByLabelText("输入值"), {target: {value: "abc"}});
    expect(form.getByRole("alert").textContent).toContain("有效的数字");
    expect(result.queryByRole("table")).toBeNull();
  });
  it("常用特殊角表包含无定义项", () => {
    render(<TrigWorkspace />);
    const rows = within(region("常用特殊角").getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(7);
    expect(rows[1].textContent).toBe("0°010");
    expect(rows[4].textContent).toBe("60°0.86602540.51.7320508");
    expect(rows[5].textContent).toBe("90°10无定义");
    expect(rows[6].textContent).toBe("180°0-10");
  });
  it("隐藏时不占用 main-content 锚点", () => {
    render(<TrigWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
  });
});
