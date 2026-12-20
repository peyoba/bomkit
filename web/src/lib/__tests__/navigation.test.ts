import { afterEach, describe, expect, it } from "vitest";
import { isToolRoute, routeFromHash, routeURL } from "../navigation";

afterEach(() => window.history.replaceState(null, "", "/"));
describe("独立功能区地址", () => {
  it("空地址和未知地址回到首页", () => {
    expect(routeFromHash("")).toBe("home");
    expect(routeFromHash("#unknown")).toBe("home");
  });
  it("各工具有可直接打开的地址", () => {
    expect(routeFromHash("#bom/excel")).toBe("excel");
    expect(routeFromHash("#bom/review")).toBe("review");
    expect(routeFromHash("#resistance")).toBe("resistance");
    expect(routeFromHash("#trace-width")).toBe("trace");
    expect(routeFromHash("#unit")).toBe("unit");
    expect(routeFromHash("#ntc")).toBe("ntc");
    expect(routeFromHash("#rc-filter")).toBe("rcfilter");
    expect(routeFromHash("#power")).toBe("power");
    expect(routeFromHash("#time-constant")).toBe("timeconstant");
    expect(routeFromHash("#wavelength")).toBe("wave");
    expect(routeFromHash("#via-current")).toBe("via");
    expect(routeFromHash("#voltage-db")).toBe("voltage");
    expect(routeFromHash("#data-size")).toBe("datasize");
    expect(routeFromHash("#skin-depth")).toBe("skin");
    expect(routeFromHash("#trig")).toBe("trig");
  });
  it("识别独立工具路由", () => {
    for (const route of ["resistance", "trace", "unit", "ntc", "rcfilter", "power", "timeconstant", "wave", "via", "voltage", "datasize", "skin", "trig"] as const) {
      expect(isToolRoute(route)).toBe(true);
    }
    for (const route of ["home", "excel", "review"] as const) {
      expect(isToolRoute(route)).toBe(false);
    }
  });
  it("导航保留部署子路径与现有查询参数", () => {
    window.history.replaceState(null, "", "/tools/?worker=mock#resistance");
    expect(routeURL("excel")).toBe("/tools/?worker=mock#bom/excel");
    expect(routeURL("home")).toBe("/tools/?worker=mock");
    expect(routeURL("trace")).toBe("/tools/?worker=mock#trace-width");
    expect(routeURL("unit")).toBe("/tools/?worker=mock#unit");
    expect(routeURL("ntc")).toBe("/tools/?worker=mock#ntc");
    expect(routeURL("rcfilter")).toBe("/tools/?worker=mock#rc-filter");
    expect(routeURL("power")).toBe("/tools/?worker=mock#power");
    expect(routeURL("timeconstant")).toBe("/tools/?worker=mock#time-constant");
    expect(routeURL("wave")).toBe("/tools/?worker=mock#wavelength");
    expect(routeURL("via")).toBe("/tools/?worker=mock#via-current");
    expect(routeURL("voltage")).toBe("/tools/?worker=mock#voltage-db");
    expect(routeURL("datasize")).toBe("/tools/?worker=mock#data-size");
    expect(routeURL("skin")).toBe("/tools/?worker=mock#skin-depth");
    expect(routeURL("trig")).toBe("/tools/?worker=mock#trig");
  });
});
