import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WaveWorkspace } from "../../pages/WaveWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("波长与频率换算器界面", () => {
  it("默认 100 MHz 真空换算：2.9979 m 与完整单位表", () => {
    render(<WaveWorkspace />);
    expect(screen.getByRole("heading", {name: "波长与频率换算器", level: 1})).not.toBeNull();
    const form = region("波长与频率换算");
    const result = region("换算结果");
    expect((form.getByLabelText("输入类型") as HTMLSelectElement).value).toBe("frequency");
    expect((form.getByLabelText("传播介质") as HTMLSelectElement).value).toBe("vacuum");
    expect((form.getByLabelText("频率 f") as HTMLInputElement).value).toBe("100");
    expect((form.getByLabelText("频率单位") as HTMLSelectElement).value).toBe("mhz");
    expect(form.queryByLabelText("自定义波速 v（m/s）")).toBeNull();
    expect(form.getByRole("status").textContent).toContain("100 MHz → λ = 2.9979 m（v = 299792458 m/s，VF 1）");
    const rows = within(result.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(rows[1].textContent).toBe("频率（Hz）100000000 Hz");
    expect(rows[2].textContent).toBe("频率（kHz）100000 kHz");
    expect(rows[3].textContent).toBe("频率（MHz）100 MHz");
    expect(rows[4].textContent).toBe("频率（GHz）0.1 GHz");
    expect(rows[5].textContent).toBe("频率（THz）0.0001 THz");
    expect(rows[6].textContent).toBe("波长（km）0.0029979246 km");
    expect(rows[7].textContent).toBe("波长（m）2.9979246 m");
    expect(rows[8].textContent).toBe("波长（cm）299.79246 cm");
    expect(rows[9].textContent).toBe("波长（mm）2997.9246 mm");
    expect(rows[10].textContent).toBe("波长（µm）2997924.6 µm");
    expect(rows[11].textContent).toBe("波长（nm）2997924600 nm");
    expect(rows[12].textContent).toBe("周期 T = 1/f10 ns");
  });
  it("切换为波长输入后反向计算频率，并支持波长单位切换", () => {
    render(<WaveWorkspace />);
    const form = region("波长与频率换算");
    const result = region("换算结果");
    fireEvent.change(form.getByLabelText("输入类型"), {target: {value: "wavelength"}});
    expect(form.queryByLabelText("频率 f")).toBeNull();
    expect((form.getByLabelText("波长 λ") as HTMLInputElement).value).toBe("3");
    expect((form.getByLabelText("波长单位") as HTMLSelectElement).value).toBe("m");
    expect(form.getByRole("status").textContent).toContain("3 m → f = 99.931 MHz（v = 299792458 m/s，VF 1）");
    fireEvent.change(form.getByLabelText("波长 λ"), {target: {value: "1"}});
    expect(form.getByRole("status").textContent).toContain("1 m → f = 299.79 MHz（v = 299792458 m/s，VF 1）");
    expect(result.getByRole("table").textContent).toContain("299.79246 MHz");
    fireEvent.change(form.getByLabelText("波长单位"), {target: {value: "cm"}});
    expect(form.getByRole("status").textContent).toContain("10 mm → f = 29.979 GHz（v = 299792458 m/s，VF 1）");
    expect(result.getByRole("table").textContent).toContain("波长（cm）1 cm");
  });
  it("切换介质预设与自定义波速", () => {
    render(<WaveWorkspace />);
    const form = region("波长与频率换算");
    fireEvent.change(form.getByLabelText("传播介质"), {target: {value: "coax"}});
    expect(form.getByRole("status").textContent)
      .toContain("100 MHz → λ = 1.9786 m（v = 197863022 m/s，VF 0.66）");
    fireEvent.change(form.getByLabelText("传播介质"), {target: {value: "microstrip"}});
    expect(form.getByRole("status").textContent)
      .toContain("100 MHz → λ = 1.499 m（v = 149896229 m/s，VF 0.5）");
    fireEvent.change(form.getByLabelText("传播介质"), {target: {value: "custom"}});
    expect((form.getByLabelText("自定义波速 v（m/s）") as HTMLInputElement).value).toBe("200000000");
    expect(form.getByRole("status").textContent)
      .toContain("100 MHz → λ = 2 m（v = 200000000 m/s，VF 0.6671）");
    fireEvent.change(form.getByLabelText("自定义波速 v（m/s）"), {target: {value: "150000000"}});
    expect(form.getByRole("status").textContent)
      .toContain("100 MHz → λ = 1.5 m（v = 150000000 m/s，VF 0.5003）");
  });
  it("非法输入显示错误并隐藏结果表，恢复后继续实时换算", () => {
    render(<WaveWorkspace />);
    const form = region("波长与频率换算");
    const result = region("换算结果");
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "0"}});
    expect(form.getByRole("alert").textContent).toContain("频率请输入大于 0");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "-1"}});
    expect(form.getByRole("alert").textContent).toContain("频率请输入大于 0");
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "abc"}});
    expect(form.getByRole("alert").textContent).toContain("有效的数字");
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: ""}});
    expect(form.queryByRole("alert")).toBeNull();
    expect(form.getByRole("status").textContent).toContain("输入频率或波长");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("频率 f"), {target: {value: "100"}});
    expect(result.getByRole("table")).not.toBeNull();
    fireEvent.change(form.getByLabelText("传播介质"), {target: {value: "custom"}});
    fireEvent.change(form.getByLabelText("自定义波速 v（m/s）"), {target: {value: "0"}});
    expect(form.getByRole("alert").textContent).toContain("自定义波速请输入大于 0");
    expect(result.queryByRole("table")).toBeNull();
    fireEvent.change(form.getByLabelText("自定义波速 v（m/s）"), {target: {value: "abc"}});
    expect(form.getByRole("alert").textContent).toContain("有效的数字");
    fireEvent.change(form.getByLabelText("自定义波速 v（m/s）"), {target: {value: "200000000"}});
    expect(result.getByRole("table")).not.toBeNull();
    fireEvent.change(form.getByLabelText("输入类型"), {target: {value: "wavelength"}});
    fireEvent.change(form.getByLabelText("波长 λ"), {target: {value: "0"}});
    expect(form.getByRole("alert").textContent).toContain("波长请输入大于 0");
    expect(result.queryByRole("table")).toBeNull();
  });
  it("常用频率波长速查表使用真空光速", () => {
    render(<WaveWorkspace />);
    const reference = region("常用频率波长速查");
    const rows = within(reference.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(8);
    expect(rows[1].textContent).toBe("1 MHz299.79 m");
    expect(rows[2].textContent).toBe("10 MHz29.979 m");
    expect(rows[3].textContent).toBe("100 MHz2.9979 m");
    expect(rows[4].textContent).toBe("1 GHz299.79 mm");
    expect(rows[5].textContent).toBe("2.4 GHz124.91 mm");
    expect(rows[6].textContent).toBe("5.8 GHz51.688 mm");
    expect(rows[7].textContent).toBe("10 GHz29.979 mm");
  });
  it("隐藏时不占用 main-content 锚点", () => {
    render(<WaveWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
  });
});
