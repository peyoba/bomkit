import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { SkinDepthWorkspace } from "../../pages/SkinDepthWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("趋肤深度计算器界面", () => {
  it("默认 1 MHz 铜材，δ 为 66.083 µm 并列出电阻率与电导率", () => {
    render(<SkinDepthWorkspace />);
    expect(screen.getByRole("heading", {name: "趋肤深度计算器", level: 1})).not.toBeNull();
    const form = region("趋肤深度计算");
    const result = region("趋肤深度结果");
    expect((form.getByLabelText("频率 f") as HTMLInputElement).value).toBe("1");
    expect((form.getByLabelText("频率单位") as HTMLSelectElement).value).toBe("mhz");
    expect((form.getByLabelText("材料") as HTMLSelectElement).value).toBe("copper");
    expect((form.getByLabelText("相对磁导率 μr") as HTMLInputElement).value).toBe("1");
    expect(form.queryByLabelText("自定义电阻率 ρ（Ω·m）")).toBeNull();
    expect(form.getByRole("status").textContent).toContain("1 MHz · 铜 · δ = 66.083 µm · μr 1");
    const rows = within(result.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(6);
    expect(rows[1].textContent).toBe("趋肤深度 δ66.083 µm");
    expect(rows[2].textContent).toBe("频率 f1 MHz");
    expect(rows[3].textContent).toBe("电阻率 ρ1.724e-8 Ω·m");
    expect(rows[4].textContent).toBe("电导率 σ58.005 MS/m");
    expect(rows[5].textContent).toBe("相对磁导率 μr1");
  });
  it("切换频率与单位：50 Hz、1 GHz 及相对磁导率 2", () => {
    render(<SkinDepthWorkspace />);
    const form = region("趋肤深度计算");
    fireEvent.change(form.getByLabelText("频率单位"), {target: {value: "hz"}});
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "50"}});
    expect(form.getByRole("status").textContent).toContain("50 Hz · 铜 · δ = 9.3455 mm · μr 1");
    fireEvent.change(form.getByLabelText("频率单位"), {target: {value: "ghz"}});
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "1"}});
    expect(form.getByRole("status").textContent).toContain("1 GHz · 铜 · δ = 2.0897 µm · μr 1");
    fireEvent.change(form.getByLabelText("相对磁导率 μr"), {target: {value: "2"}});
    expect(form.getByRole("status").textContent).toContain("δ = 1.4777 µm · μr 2");
    expect(region("趋肤深度结果").getByRole("table").textContent).toContain("相对磁导率 μr2");
  });
  it("铝、金、银预设与自定义电阻率", () => {
    render(<SkinDepthWorkspace />);
    const form = region("趋肤深度计算");
    fireEvent.change(form.getByLabelText("材料"), {target: {value: "aluminum"}});
    expect(form.getByRole("status").textContent).toContain("1 MHz · 铝 · δ = 81.93 µm");
    fireEvent.change(form.getByLabelText("材料"), {target: {value: "gold"}});
    expect(form.getByRole("status").textContent).toContain("1 MHz · 金 · δ = 78.617 µm");
    fireEvent.change(form.getByLabelText("材料"), {target: {value: "silver"}});
    expect(form.getByRole("status").textContent).toContain("1 MHz · 银 · δ = 63.463 µm");
    fireEvent.change(form.getByLabelText("材料"), {target: {value: "custom"}});
    expect((form.getByLabelText("自定义电阻率 ρ（Ω·m）") as HTMLInputElement).value).toBe("5e-8");
    expect(form.getByRole("status").textContent).toContain("1 MHz · 自定义 · δ = 112.54 µm");
    expect(region("趋肤深度结果").getByRole("table").textContent).toContain("电阻率 ρ5e-8 Ω·m");
    fireEvent.change(form.getByLabelText("自定义电阻率 ρ（Ω·m）"), {target: {value: "1e-8"}});
    expect(region("趋肤深度结果").getByRole("table").textContent).toContain("电阻率 ρ1e-8 Ω·m");
    expect(region("趋肤深度结果").getByRole("table").textContent).toContain("电导率 σ100 MS/m");
  });
  it("非法输入显示错误并隐藏结果表，参考表仍保留", () => {
    render(<SkinDepthWorkspace />);
    const form = region("趋肤深度计算");
    const result = region("趋肤深度结果");
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "0"}});
    expect(form.getByRole("alert").textContent).toContain("频率请输入大于 0");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "abc"}});
    expect(form.getByRole("alert").textContent).toContain("有效的数字");
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: ""}});
    expect(form.queryByRole("alert")).toBeNull();
    expect(form.getByRole("status").textContent).toContain("输入频率后立即显示");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "1"}});
    expect(result.getByRole("table")).not.toBeNull();
    fireEvent.change(form.getByLabelText("相对磁导率 μr"), {target: {value: "0"}});
    expect(form.getByRole("alert").textContent).toContain("相对磁导率请输入大于 0");
    fireEvent.change(form.getByLabelText("相对磁导率 μr"), {target: {value: "1"}});
    fireEvent.change(form.getByLabelText("材料"), {target: {value: "custom"}});
    fireEvent.change(form.getByLabelText("自定义电阻率 ρ（Ω·m）"), {target: {value: "0"}});
    expect(form.getByRole("alert").textContent).toContain("自定义电阻率请输入大于 0");
    expect(result.queryByRole("table")).toBeNull();
    expect(region("铜材趋肤深度速查").getByRole("table").textContent).toContain("1 MHz");
  });
  it("铜材速查表与公式一致", () => {
    render(<SkinDepthWorkspace />);
    const rows = within(region("铜材趋肤深度速查").getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(9);
    expect(rows[1].textContent).toBe("50 Hz9.3455 mm");
    expect(rows[2].textContent).toBe("1 kHz2.0897 mm");
    expect(rows[4].textContent).toBe("100 kHz208.97 µm");
    expect(rows[5].textContent).toBe("1 MHz66.083 µm");
    expect(rows[8].textContent).toBe("1 GHz2.0897 µm");
  });
  it("隐藏时不占用 main-content 锚点", () => {
    render(<SkinDepthWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
  });
});
