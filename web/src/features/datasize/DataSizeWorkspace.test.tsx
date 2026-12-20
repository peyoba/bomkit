import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DataSizeWorkspace } from "../../pages/DataSizeWorkspace";

afterEach(cleanup);
const region = (name: string) => within(screen.getByRole("region", {name}));

describe("KB 与 GB 换算器界面", () => {
  it("默认 1 GB 同时输出十进制与二进制结果", () => {
    render(<DataSizeWorkspace />);
    expect(screen.getByRole("heading", {name: "KB 与 GB 换算器", level: 1})).not.toBeNull();
    const convert = region("数据容量换算");
    expect((convert.getByLabelText("数据标准") as HTMLSelectElement).value).toBe("decimal");
    expect((convert.getByLabelText("数据数值") as HTMLInputElement).value).toBe("1");
    expect((convert.getByLabelText("输入单位") as HTMLSelectElement).value).toBe("gb");
    expect(convert.getByRole("status").textContent).toContain("1 GB = 0.931323 GiB（二进制）");
    const rows = within(convert.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(10);
    expect(rows[1].textContent).toBe("字节（B）1000000000 B");
    expect(rows[2].textContent).toBe("十进制 · 千字节（KB）1000000 KB");
    expect(rows[3].textContent).toBe("十进制 · 兆字节（MB）1000 MB");
    expect(rows[4].textContent).toBe("十进制 · 吉字节（GB）1 GB");
    expect(rows[5].textContent).toBe("十进制 · 太字节（TB）0.001 TB");
    expect(rows[6].textContent).toBe("二进制 · 千二进制字节（KiB）976562.5 KiB");
    expect(rows[7].textContent).toBe("二进制 · 兆二进制字节（MiB）953.67432 MiB");
    expect(rows[8].textContent).toBe("二进制 · 吉二进制字节（GiB）0.93132257 GiB");
    expect(rows[9].textContent).toBe("二进制 · 太二进制字节（TiB）0.0009094947 TiB");
  });
  it("切换二进制标准后单位映射为 GiB，并可换算 KiB", () => {
    render(<DataSizeWorkspace />);
    const convert = region("数据容量换算");
    fireEvent.change(convert.getByLabelText("数据标准"), {target: {value: "binary"}});
    expect((convert.getByLabelText("输入单位") as HTMLSelectElement).value).toBe("gib");
    expect(convert.getByRole("status").textContent).toContain("1 GiB = 1.07374 GB（十进制）");
    expect(convert.getByRole("table").textContent).toContain("十进制 · 吉字节（GB）1.0737418 GB");
    expect(convert.getByRole("table").textContent).toContain("二进制 · 吉二进制字节（GiB）1 GiB");
    expect(convert.getByRole("table").textContent).toContain("二进制 · 兆二进制字节（MiB）1024 MiB");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "kib"}});
    expect(convert.getByRole("status").textContent).toContain("1 KiB = 1.024 KB（十进制）");
    expect(convert.getByRole("table").textContent).toContain("十进制 · 千字节（KB）1.024 KB");
    expect(convert.getByRole("table").textContent).toContain("二进制 · 千二进制字节（KiB）1 KiB");
    fireEvent.change(convert.getByLabelText("数据标准"), {target: {value: "decimal"}});
    expect((convert.getByLabelText("输入单位") as HTMLSelectElement).value).toBe("kb");
    expect(convert.getByRole("status").textContent).toContain("1 KB = 0.976563 KiB（二进制）");
  });
  it("支持 0、小数与 1000 KB 换算，非法输入显示错误", () => {
    render(<DataSizeWorkspace />);
    const convert = region("数据容量换算");
    fireEvent.change(convert.getByLabelText("数据数值"), {target: {value: "0"}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("status").textContent).toContain("0 GB = 0 GiB（二进制）");
    expect(convert.getByRole("table").textContent).toContain("字节（B）0 B");
    fireEvent.change(convert.getByLabelText("输入单位"), {target: {value: "kb"}});
    fireEvent.change(convert.getByLabelText("数据数值"), {target: {value: "1000"}});
    expect(convert.getByRole("status").textContent).toContain("1000 KB = 976.563 KiB（二进制）");
    expect(convert.getByRole("table").textContent).toContain("十进制 · 兆字节（MB）1 MB");
    fireEvent.change(convert.getByLabelText("数据数值"), {target: {value: "-1"}});
    expect(convert.getByRole("alert").textContent).toContain("大于或等于 0");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("数据数值"), {target: {value: "abc"}});
    expect(convert.getByRole("alert").textContent).toContain("有效的数字");
    fireEvent.change(convert.getByLabelText("数据数值"), {target: {value: ""}});
    expect(convert.queryByRole("alert")).toBeNull();
    expect(convert.getByRole("status").textContent).toContain("输入数据数值");
    expect(convert.queryByRole("table")).toBeNull();
    fireEvent.change(convert.getByLabelText("数据数值"), {target: {value: "1.5"}});
    expect(convert.getByRole("table")).not.toBeNull();
    expect(convert.getByRole("status").textContent).toContain("1.5 KB = 1.46484 KiB（二进制）");
  });
  it("常见容量换算表列出十进制与二进制基本关系", () => {
    render(<DataSizeWorkspace />);
    const rows = within(region("常见容量换算").getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(7);
    expect(rows[1].textContent).toBe("1 KB1000 B");
    expect(rows[2].textContent).toBe("1 KiB1024 B");
    expect(rows[5].textContent).toBe("1 GB1000 MB");
    expect(rows[6].textContent).toBe("1 GiB1024 MiB");
  });
  it("隐藏时不占用 main-content 锚点", () => {
    render(<DataSizeWorkspace active={false} />);
    expect(document.getElementById("main-content")).toBeNull();
  });
});
