export type AppRoute = "home" | "excel" | "review" | "resistance" | "trace" | "unit" | "ntc" | "rcfilter" | "power" | "timeconstant" | "wave" | "via" | "voltage" | "datasize" | "skin" | "trig";
export type ToolRoute = "resistance" | "trace" | "unit" | "ntc" | "rcfilter" | "power" | "timeconstant" | "wave" | "via" | "voltage" | "datasize" | "skin" | "trig";

/** 独立工具：切换时隐藏实例、保留草稿，且不占用 BOM 的会话与 Worker。 */
export const TOOL_ROUTES: readonly ToolRoute[] = ["resistance", "trace", "unit", "ntc", "rcfilter", "power", "timeconstant", "wave", "via", "voltage", "datasize", "skin", "trig"];

const hashes: Record<AppRoute, string> = {
  home: "",
  excel: "#bom/excel",
  review: "#bom/review",
  resistance: "#resistance",
  trace: "#trace-width",
  unit: "#unit",
  ntc: "#ntc",
  rcfilter: "#rc-filter",
  power: "#power",
  timeconstant: "#time-constant",
  wave: "#wavelength",
  via: "#via-current",
  voltage: "#voltage-db",
  datasize: "#data-size",
  skin: "#skin-depth",
  trig: "#trig",
};

/** Hash URLs work on Vercel, Cloudflare and static hosting without server rewrites. */
export function routeFromHash(hash: string): AppRoute {
  return (Object.keys(hashes) as AppRoute[]).find(route => hashes[route] === hash) ?? "home";
}

export function routeURL(route: AppRoute): string {
  return `${window.location.pathname}${window.location.search}${hashes[route]}`;
}

export function isToolRoute(route: AppRoute): route is ToolRoute {
  return (TOOL_ROUTES as readonly AppRoute[]).includes(route);
}
