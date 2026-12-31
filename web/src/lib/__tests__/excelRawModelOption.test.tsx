import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ExcelWorkspace } from "../../pages/ExcelWorkspace";
import { useSessionStore } from "../../stores/sessionStore";

vi.mock("../../workers/singleton", () => ({ getWorkerClient: () => ({ excel: vi.fn(), review: vi.fn() }) }));

beforeAll(() => {
  // jsdom 缺少 antd 交互部件（Select 等）依赖的浏览器 API。
  globalThis.ResizeObserver ??= class {observe() {} unobserve() {} disconnect() {}} as unknown as typeof ResizeObserver;
  if (!window.matchMedia) window.matchMedia = ((query: string) => ({matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false})) as unknown as typeof window.matchMedia;
});
beforeEach(() => {vi.clearAllMocks(); useSessionStore.getState().resetAll();});
afterEach(cleanup);

describe("Excel 导出选项：原始BOM型号核对列", () => {
  it("默认不勾选：主表为本地模板列 + 末尾精度列", () => {
    render(<ExcelWorkspace />);
    const box = screen.getByTestId("excel-raw-model") as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(useSessionStore.getState().excelRawModel).toBe(false);
  });

  it("勾选后写回会话状态，可直接透传 include_raw_model", () => {
    render(<ExcelWorkspace />);
    const box = screen.getByTestId("excel-raw-model") as HTMLInputElement;
    fireEvent.click(box);
    expect(useSessionStore.getState().excelRawModel).toBe(true);
    expect(box.checked).toBe(true);
    act(() => { useSessionStore.getState().setExcelRawModel(false); });
    expect(box.checked).toBe(false);
  });

  it("与原始输入/校对提示开关互不影响，resetAll 恢复默认", () => {
    render(<ExcelWorkspace />);
    const trace = screen.getByTestId("excel-trace") as HTMLInputElement;
    const rawModel = screen.getByTestId("excel-raw-model") as HTMLInputElement;
    expect(trace.checked).toBe(true);
    fireEvent.click(rawModel);
    expect(trace.checked).toBe(true);
    expect(useSessionStore.getState().excelTrace).toBe(true);
    act(() => { useSessionStore.getState().resetAll(); });
    expect(useSessionStore.getState().excelRawModel).toBe(false);
  });
});
