export type AppRoute = "home" | "excel" | "review" | "resistance" | "trace" | "unit" | "ntc";
export type ToolRoute = "resistance" | "trace" | "unit" | "ntc";

/** 独立工具：切换时隐藏实例、保留草稿，且不占用 BOM 的会话与 Worker。 */
export const TOOL_ROUTES: readonly ToolRoute[] = ["resistance", "trace", "unit", "ntc"];

const hashes: Record<AppRoute, string> = {
  home: "",
  excel: "#bom/excel",
  review: "#bom/review",
  resistance: "#resistance",
  trace: "#trace-width",
  unit: "#unit",
  ntc: "#ntc",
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
