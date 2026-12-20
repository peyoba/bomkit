import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import { Home } from "./pages/Home";
import { AppHeader } from "./components/AppHeader";
import { isToolRoute, routeFromHash, routeURL, type AppRoute, type ToolRoute } from "./lib/navigation";

const ExcelWorkspace = lazy(() => import("./pages/ExcelWorkspace").then(module => ({default: module.ExcelWorkspace})));
const ReviewWorkspace = lazy(() => import("./pages/ReviewWorkspace").then(module => ({default: module.ReviewWorkspace})));
const ResistanceWorkspace = lazy(() => import("./pages/ResistanceWorkspace").then(module => ({default: module.ResistanceWorkspace})));
const TraceWorkspace = lazy(() => import("./pages/TraceWorkspace").then(module => ({default: module.TraceWorkspace})));
const UnitWorkspace = lazy(() => import("./pages/UnitWorkspace").then(module => ({default: module.UnitWorkspace})));
const NtcWorkspace = lazy(() => import("./pages/NtcWorkspace").then(module => ({default: module.NtcWorkspace})));
const RcFilterWorkspace = lazy(() => import("./pages/RcFilterWorkspace").then(module => ({default: module.RcFilterWorkspace})));
const PowerWorkspace = lazy(() => import("./pages/PowerWorkspace").then(module => ({default: module.PowerWorkspace})));
const TimeConstantWorkspace = lazy(() => import("./pages/TimeConstantWorkspace").then(module => ({default: module.TimeConstantWorkspace})));
const WaveWorkspace = lazy(() => import("./pages/WaveWorkspace").then(module => ({default: module.WaveWorkspace})));
const ViaWorkspace = lazy(() => import("./pages/ViaWorkspace").then(module => ({default: module.ViaWorkspace})));
const VoltageWorkspace = lazy(() => import("./pages/VoltageWorkspace").then(module => ({default: module.VoltageWorkspace})));
const DataSizeWorkspace = lazy(() => import("./pages/DataSizeWorkspace").then(module => ({default: module.DataSizeWorkspace})));
const SkinDepthWorkspace = lazy(() => import("./pages/SkinDepthWorkspace").then(module => ({default: module.SkinDepthWorkspace})));
const TrigWorkspace = lazy(() => import("./pages/TrigWorkspace").then(module => ({default: module.TrigWorkspace})));

const historyKey = "__bomkitRouteIndex";
function currentHistoryIndex(): number | null {
  const index = window.history.state?.[historyKey];
  return typeof index === "number" && Number.isSafeInteger(index) ? index : null;
}
function indexedState(index: number) {
  return {...window.history.state, [historyKey]: index};
}

/** antd 只负责交互部件；颜色与圆角按方向 E 的 tokens.css 取值（十六进制为同一 oklch 的换算）。 */
const theme = {
  token: {
    colorPrimary: "#bf2e16", colorSuccess: "#2b654b", colorWarning: "#8f5300", colorError: "#b00008", colorInfo: "#4d5857",
    colorText: "#152120", colorTextSecondary: "#4d5857", colorTextTertiary: "#5b6665",
    colorBgContainer: "#fbfdfb", colorBgLayout: "#f4f8f4", colorBgElevated: "#fbfdfb",
    colorBorder: "#c9d0c9", colorBorderSecondary: "#dfe4e0",
    borderRadius: 2, borderRadiusSM: 2, borderRadiusLG: 3,
    fontFamily: '"Avenir Next", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    fontSize: 14, controlHeight: 40,
  },
};

function App() {
  const [route, setRoute] = useState<AppRoute>(() => routeFromHash(window.location.hash));
  const [visitedTools, setVisitedTools] = useState<ReadonlySet<ToolRoute>>(() => {
    const initial = routeFromHash(window.location.hash);
    return new Set<ToolRoute>(isToolRoute(initial) ? [initial] : []);
  });
  const [excelBusy, setExcelBusy] = useState(false);
  const historyIndex = useRef(currentHistoryIndex() ?? 0);
  const restoringHistory = useRef(false);

  useEffect(() => {
    window.history.replaceState(indexedState(historyIndex.current), "");
  }, []);

  function navigate(next: AppRoute) {
    if (excelBusy || next === route) return;
    historyIndex.current += 1;
    window.history.pushState(indexedState(historyIndex.current), "", routeURL(next));
    if (isToolRoute(next)) setVisitedTools(previous => previous.has(next) ? previous : new Set(previous).add(next));
    setRoute(next);
  }

  useEffect(() => {
    const syncRoute = (event: PopStateEvent | HashChangeEvent) => {
      const destinationIndex = currentHistoryIndex();
      if (restoringHistory.current) {
        if (destinationIndex === historyIndex.current) restoringHistory.current = false;
        return;
      }
      if (excelBusy) {
        if (destinationIndex === historyIndex.current) {
          // A same-entry hash replacement is safe to undo; never rewrite a Back/Forward destination.
          window.history.replaceState(indexedState(historyIndex.current), "", routeURL(route));
        } else {
          restoringHistory.current = true;
          window.history.go(destinationIndex === null
            ? (event.type === "hashchange" ? -1 : 1)
            : historyIndex.current - destinationIndex);
        }
        return;
      }
      historyIndex.current = destinationIndex ?? historyIndex.current + 1;
      if (destinationIndex === null) window.history.replaceState(indexedState(historyIndex.current), "");
      const next = routeFromHash(window.location.hash);
      if (isToolRoute(next)) setVisitedTools(previous => previous.has(next) ? previous : new Set(previous).add(next));
      setRoute(next);
    };
    window.addEventListener("popstate", syncRoute);
    window.addEventListener("hashchange", syncRoute);
    return () => {
      window.removeEventListener("popstate", syncRoute);
      window.removeEventListener("hashchange", syncRoute);
    };
  }, [excelBusy, route]);

  useEffect(() => {
    const titles: Record<AppRoute, string> = {
      home: "硬件工程师的日常工具", excel: "BOM 转 Excel", review: "BOM 网页校对", resistance: "电阻计算器",
      trace: "PCB 走线线宽与电流计算器", unit: "英制与公制尺寸转换器", ntc: "NTC 电阻值与温度核查表",
      rcfilter: "RC 滤波器计算器", power: "W、dBW 与 dBm 转换计算器", timeconstant: "电容时间常数计算器",
      wave: "波长与频率换算器",
      via: "PCB 过孔载流计算器", voltage: "V、dBV 与 dBuV 转换计算器", datasize: "KB 与 GB 换算器",
      skin: "趋肤深度计算器", trig: "三角函数计算器",
    };
    document.title = `Aistone 工具箱 · ${titles[route]}`;
  }, [route]);

  return (
    <ConfigProvider locale={zhCN} theme={theme}>
      <div className="e-layout">
        <a className="e-skip-link" href="#main-content" onClick={event => {
          event.preventDefault();
          const main = document.getElementById("main-content");
          main?.setAttribute("tabindex", "-1");
          main?.focus();
        }}>跳到主要内容</a>
        <AppHeader route={route} disabled={excelBusy} onNavigate={navigate} />
        <Suspense fallback={<main className="e-page e-wrap" id="main-content" aria-busy="true"><p role="status">正在打开工具…</p></main>}>
          {route === "home" && <Home onNavigate={navigate} />}
          {route === "excel" && <ExcelWorkspace onActivityChange={setExcelBusy} />}
          {route === "review" && <ReviewWorkspace />}
          {visitedTools.has("resistance") && <div hidden={route !== "resistance"}>
            <ResistanceWorkspace active={route === "resistance"} />
          </div>}
          {visitedTools.has("trace") && <div hidden={route !== "trace"}>
            <TraceWorkspace active={route === "trace"} />
          </div>}
          {visitedTools.has("unit") && <div hidden={route !== "unit"}>
            <UnitWorkspace active={route === "unit"} />
          </div>}
          {visitedTools.has("ntc") && <div hidden={route !== "ntc"}>
            <NtcWorkspace active={route === "ntc"} />
          </div>}
          {visitedTools.has("rcfilter") && <div hidden={route !== "rcfilter"}>
            <RcFilterWorkspace active={route === "rcfilter"} />
          </div>}
          {visitedTools.has("power") && <div hidden={route !== "power"}>
            <PowerWorkspace active={route === "power"} />
          </div>}
          {visitedTools.has("timeconstant") && <div hidden={route !== "timeconstant"}>
            <TimeConstantWorkspace active={route === "timeconstant"} />
          </div>}
          {visitedTools.has("wave") && <div hidden={route !== "wave"}>
            <WaveWorkspace active={route === "wave"} />
          </div>}
          {visitedTools.has("via") && <div hidden={route !== "via"}>
            <ViaWorkspace active={route === "via"} />
          </div>}
          {visitedTools.has("voltage") && <div hidden={route !== "voltage"}>
            <VoltageWorkspace active={route === "voltage"} />
          </div>}
          {visitedTools.has("datasize") && <div hidden={route !== "datasize"}>
            <DataSizeWorkspace active={route === "datasize"} />
          </div>}
          {visitedTools.has("skin") && <div hidden={route !== "skin"}>
            <SkinDepthWorkspace active={route === "skin"} />
          </div>}
          {visitedTools.has("trig") && <div hidden={route !== "trig"}>
            <TrigWorkspace active={route === "trig"} />
          </div>}
        </Suspense>
      </div>
    </ConfigProvider>
  );
}

export default App;
