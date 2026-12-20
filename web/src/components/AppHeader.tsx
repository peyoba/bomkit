import type { AppRoute } from "../lib/navigation";
export type { AppRoute } from "../lib/navigation";

const TOP_TABS: readonly {route: AppRoute; label: string}[] = [
  {route: "excel", label: "BOM 工具"},
  {route: "resistance", label: "电阻计算器"},
  {route: "trace", label: "走线计算器"},
  {route: "unit", label: "尺寸转换"},
  {route: "ntc", label: "NTC 核查"},
  {route: "rcfilter", label: "RC 滤波"},
  {route: "power", label: "功率换算"},
  {route: "timeconstant", label: "时间常数"},
  {route: "wave", label: "波长换算"},
  {route: "via", label: "过孔载流"},
  {route: "voltage", label: "电压 dB"},
  {route: "datasize", label: "数据大小"},
  {route: "skin", label: "趋肤深度"},
  {route: "trig", label: "三角函数"},
];

export function AppHeader({route, onNavigate, disabled = false}: {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  disabled?: boolean;
}) {
  const isBom = route === "excel" || route === "review";
  return <header className="e-topbar">
    <div className="e-wrap e-topbar-inner">
      <button type="button" className="e-brand" aria-label="Aistone 工具箱首页" disabled={disabled} onClick={() => onNavigate("home")}>Aistone 工具箱</button>
      <span className="e-brand-tag e-mono">硬件工程工具</span>
      <nav className="e-nav" aria-label="工具导航">
        {TOP_TABS.map(tab => <button key={tab.route} type="button" className="e-nav-item"
          aria-current={tab.route === "excel" ? (isBom ? "location" : undefined) : (route === tab.route ? "page" : undefined)}
          disabled={disabled} onClick={() => onNavigate(tab.route)}>{tab.label}</button>)}
      </nav>
      <span className="e-local-note"><span className="e-brand-tag e-mono">本地处理</span>数据不出浏览器</span>
    </div>
    {(route === "home" || isBom) && <nav className="e-wrap e-subnav" aria-label="BOM 功能">
      <span className="e-subnav-label">BOM 工具</span>
      <button type="button" className="e-nav-item" aria-current={route === "excel" ? "page" : undefined}
        disabled={disabled} onClick={() => onNavigate("excel")}>Excel 转换</button>
      <button type="button" className="e-nav-item" aria-label="网页校对（可选）" aria-current={route === "review" ? "page" : undefined}
        disabled={disabled} onClick={() => onNavigate("review")}>网页校对<span className="e-nav-optional">可选</span></button>
    </nav>}
  </header>;
}
