import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { VoltageWorkspace } from "../../pages/VoltageWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("V、dBV 与 dBuV 转换计算器界面", () => {
  it("默认 1 V 实时换算，表格列出全部电压单位", () => {
    render(<VoltageWorkspace />);
    expect(screen.getByRole("heading", {name: "V、dBV 与 dBuV 转换计算器", level: 1})).not.toBeNull();
    const convert = region("电压单位换算");
    expect((convert.getByLabelText("电压数值") as HTMLInputElement).value).toBe("1");
    expect((convert.getByLabelText("输入单位") as HTMLSelectElement).value).toBe("v");
    expect(convert.getByRole("status").textContent)
      .toContain("1 V = 1000 mV = 1000000 µV = 0 dBV = 120 dBuV");
    const rows = within(convert.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(6);
    expect(rows[1].textContent).toBe("伏特（V）1 V");
    expect(rows[2].textContent).toBe("毫伏（mV）1000 mV");
    expect(rows[3].textContent).toBe("微伏（µV）1000000 µV");
    expect(rows[4].textContent).toBe("分贝伏（dBV）0 dBV");
    expect(rows[5].textContent).toBe("分贝微伏（dBuV）120 dBuV");
  });
  it("切换单位与负 dB 值：60 dBuV、-60 dBV、2 V 与 3.3 V", () => {
    render(<VoltageWorkspace />);
    const convert = region("电压单位换算");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "dbuv"}});
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "60"}});
    expect(convert.getByRole("status").textContent)
      .toContain("0.001 V = 1 mV = 1000 µV = -60 dBV = 60 dBuV");
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "0"}});
    expect(convert.getByRole("status").textContent)
      .toContain("0.000001 V = 0.001 mV = 1 µV = -120 dBV = 0 dBuV");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "dbv"}});
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "-60"}});
    expect(convert.getByRole("status").textContent)
      .toContain("0.001 V = 1 mV = 1000 µV = -60 dBV = 60 dBuV");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "v"}});
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "2"}});
    expect(convert.getByRole("status").textContent)
      .toContain("2 V = 2000 mV = 2000000 µV = 6.0206 dBV = 126.021 dBuV");
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "3.3"}});
    expect(convert.getByRole("status").textContent)
      .toContain("3.3 V = 3300 mV = 3300000 µV = 10.3703 dBV = 130.37 dBuV");
  });
  it("线性单位拒绝 0 与负数，非法输入隐藏表格并可恢复", () => {
    render(<VoltageWorkspace />);
    const convert = region("电压单位换算");
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "0"}});
    expect(convert.getByRole("alert").textContent).toContain("大于 0");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "-1"}});
    expect(convert.getByRole("alert").textContent).toContain("大于 0");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "mv"}});
    expect(convert.getByRole("alert").textContent).toContain("大于 0");
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "1000"}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("status").textContent)
      .toContain("1 V = 1000 mV = 1000000 µV = 0 dBV = 120 dBuV");
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "abc"}});
    expect(convert.getByRole("alert").textContent).toContain("有效的数字");
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: ""}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("status").textContent).toContain("输入电压数值");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "1"}});
    expect(convert.getByRole("table")).not.toBeNull();
    expect(convert.getByRole("status").textContent).toContain("0.001 V = 1 mV");
  });
  it("超大 dB 值显示范围错误，参考表仍保留", () => {
    render(<VoltageWorkspace />);
    const convert = region("电压单位换算");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "dbuv"}});
    fireEvent.change(convert.getByLabelText("电压数值"), {target: {value: "8000"}});
    expect(convert.getByRole("alert").textContent).toContain("超出可换算范围");
    expect(convert.queryByRole("table")).toBeNull();
    expect(region("常用电压参考").getByRole("table").textContent).toContain("120 dBuV");
  });
  it("常用电压参考表与换算结果一致", () => {
    render(<VoltageWorkspace />);
    const rows = within(region("常用电压参考").getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(7);
    expect(rows[1].textContent).toBe("0 dBuV-120 dBV0.001 mV0.000001 V");
    expect(rows[3].textContent).toBe("60 dBuV-60 dBV1 mV0.001 V");
    expect(rows[4].textContent).toBe("120 dBuV0 dBV1000 mV1 V");
    expect(rows[6].textContent).toBe("160 dBuV40 dBV100000 mV100 V");
  });
  it("隐藏时不占用 main-content 锚点", () => {
    render(<VoltageWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
  });
});
