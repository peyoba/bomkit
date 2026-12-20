import { useState, type FormEvent } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { formatSignificant, parsePositiveNumber } from "../lib/measure";
import {
  COPPER_WEIGHTS, MM_PER_MIL, TRACE_LAYERS, copperWeightDefinition, maximumCurrentResults,
  minimumWidthResults, temperatureRiseResults, type CopperWeightOz, type TraceLayer, type TraceResult,
} from "../features/trace/traceWidth";
import "../features/trace/trace.css";

const COPPER_OPTIONS = COPPER_WEIGHTS.map(weight => ({value: String(weight.oz), label: weight.label}));
const LAYER_OPTIONS = TRACE_LAYERS.map(layer => ({value: layer.value, label: layer.label}));
const WIDTH_UNIT_OPTIONS = [
  {value: "mm", label: "毫米（mm）"},
  {value: "mil", label: "密耳（mil）"},
];
const REVERSE_TARGET_OPTIONS = [
  {value: "current", label: "最大载流（按允许温升）"},
  {value: "rise", label: "预计温升（按电流）"},
];

interface ForwardFields { currentA: string; deltaTC: string; copper: string; layer: TraceLayer }
interface ReverseFields {
  width: string;
  widthUnit: "mm" | "mil";
  target: "current" | "rise";
  deltaTC: string;
  currentA: string;
  copper: string;
  layer: TraceLayer;
}

type ResultSet =
  | {kind: "width"; title: string; summary: string; rows: TraceResult[]}
  | {kind: "current"; title: string; summary: string; rows: TraceResult[]}
  | {kind: "rise"; title: string; summary: string; rows: TraceResult[]};

function fmt(value: number): string {
  return formatSignificant(value, 5);
}

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

function layerName(layer: TraceLayer): string {
  return layer === "external" ? "外层" : "内层";
}

function copperFrom(value: string) {
  return copperWeightDefinition(Number(value) as CopperWeightOz);
}

export function TraceWorkspace({active = true}: {active?: boolean}) {
  const [forward, setForward] = useState<ForwardFields>({currentA: "1", deltaTC: "10", copper: "1", layer: "external"});
  const [reverse, setReverse] = useState<ReverseFields>({
    width: "0.3", widthUnit: "mm", target: "current", deltaTC: "10", currentA: "1", copper: "1", layer: "external",
  });
  const [result, setResult] = useState<ResultSet | null>(null);
  const [error, setError] = useState("");

  function updateForward(patch: Partial<ForwardFields>) {
    setForward(previous => ({...previous, ...patch}));
  }

  function updateReverse(patch: Partial<ReverseFields>) {
    setReverse(previous => ({...previous, ...patch}));
  }

  function runForward(event: FormEvent) {
    event.preventDefault();
    try {
      const currentA = parsePositiveNumber(forward.currentA, "电流");
      const deltaTC = parsePositiveNumber(forward.deltaTC, "允许温升");
      const copper = copperFrom(forward.copper);
      const rows = minimumWidthResults({currentA, deltaTC, thicknessMils: copper.mils, layer: forward.layer});
      setResult({
        kind: "width",
        title: "最小线宽",
        summary: `电流 ${fmt(currentA)} A · 允许温升 ${fmt(deltaTC)} °C · 铜厚 ${copper.label} · ${layerName(forward.layer)}`,
        rows,
      });
      setError("");
    } catch (cause) {
      setError(cleanMessage(cause, "计算失败，请检查输入。"));
      setResult(null);
    }
  }

  function runReverse(event: FormEvent) {
    event.preventDefault();
    try {
      const widthValue = parsePositiveNumber(reverse.width, "线宽");
      const widthMils = reverse.widthUnit === "mm" ? widthValue / MM_PER_MIL : widthValue;
      const widthMm = widthMils * MM_PER_MIL;
      const copper = copperFrom(reverse.copper);
      const widthSummary = `线宽 ${fmt(widthMm)} mm（${fmt(widthMils)} mil） · 铜厚 ${copper.label} · ${layerName(reverse.layer)}`;
      if (reverse.target === "current") {
        const deltaTC = parsePositiveNumber(reverse.deltaTC, "允许温升");
        const rows = maximumCurrentResults({
          widthMils, deltaTC, thicknessMils: copper.mils, layer: reverse.layer,
        });
        setResult({kind: "current", title: "最大载流", summary: `${widthSummary} · 允许温升 ${fmt(deltaTC)} °C`, rows});
      } else {
        const currentA = parsePositiveNumber(reverse.currentA, "电流");
        const rows = temperatureRiseResults({
          widthMils, currentA, thicknessMils: copper.mils, layer: reverse.layer,
        });
        setResult({kind: "rise", title: "预计温升", summary: `${widthSummary} · 电流 ${fmt(currentA)} A`, rows});
      }
      setError("");
    } catch (cause) {
      setError(cleanMessage(cause, "计算失败，请检查输入。"));
      setResult(null);
    }
  }

  const columns = result === null
    ? []
    : result.kind === "width"
      ? ["最小线宽 / mm", "最小线宽 / mil", "截面积 / mm²", "电流密度 / (A/mm²)"]
      : result.kind === "current"
        ? ["最大载流 / A", "截面积 / mm²", "电流密度 / (A/mm²)"]
        : ["预计温升 / °C", "截面积 / mm²", "电流密度 / (A/mm²)"];

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">TRACE WIDTH · 走线载流估算</p><h1>PCB 走线线宽与电流计算器</h1>
          <p className="e-intro-copy">按 IPC-2221 与 IPC-2152（Brooks &amp; Adam 拟合）分别估算最小线宽、最大载流与预计温升，支持外层与内层铜厚档位。</p></div>
        <div className="e-intro-meta"><p>IPC-2221 / IPC-2152</p><p className="e-mono">I · ΔT · W · oz</p></div>
      </div>
      <div className="tw-grid">
        <section className="e-block" aria-labelledby="tw-forward-title">
          <div className="e-block-head"><span className="e-block-no">01</span><h2 id="tw-forward-title">最小线宽计算</h2></div>
          <form className="e-block-body" onSubmit={runForward}>
            <div className="e-field-grid cols-2">
              <NumberField id="tw-current" label="电流" unit="A" value={forward.currentA}
                onChange={value => updateForward({currentA: value})} />
              <NumberField id="tw-delta" label="允许温升" unit="°C" value={forward.deltaTC}
                onChange={value => updateForward({deltaTC: value})} />
              <SelectField id="tw-copper" label="铜厚" value={forward.copper} options={COPPER_OPTIONS}
                onChange={value => updateForward({copper: value})} />
              <SelectField id="tw-layer" label="层别" value={forward.layer} options={LAYER_OPTIONS}
                onChange={value => updateForward({layer: value as TraceLayer})} />
            </div>
            <div className="tw-actions">
              <button type="submit" className="e-btn e-btn-primary">计算最小线宽</button>
            </div>
            <p className="e-boundary">IPC-2221 为经验保守估算；IPC-2152 采用 Brooks &amp; Adam 对 IPC-2152 数据的闭合拟合，外层所有铜厚共用系数，内层按铜厚档位选择系数。</p>
          </form>
        </section>
        <section className="e-block" aria-labelledby="tw-reverse-title">
          <div className="e-block-head"><span className="e-block-no">02</span><h2 id="tw-reverse-title">反向核算</h2></div>
          <form className="e-block-body" onSubmit={runReverse}>
            <div className="e-field-grid cols-2">
              <SelectField id="tw-reverse-target" label="反算项目" value={reverse.target} options={REVERSE_TARGET_OPTIONS}
                onChange={value => updateReverse({target: value as "current" | "rise"})} />
              <NumberField id="tw-reverse-width" label="线宽" value={reverse.width}
                onChange={value => updateReverse({width: value})} />
              <SelectField id="tw-reverse-width-unit" label="线宽单位" value={reverse.widthUnit} options={WIDTH_UNIT_OPTIONS}
                onChange={value => updateReverse({widthUnit: value as "mm" | "mil"})} />
              <SelectField id="tw-reverse-copper" label="铜厚" value={reverse.copper} options={COPPER_OPTIONS}
                onChange={value => updateReverse({copper: value})} />
              <SelectField id="tw-reverse-layer" label="层别" value={reverse.layer} options={LAYER_OPTIONS}
                onChange={value => updateReverse({layer: value as TraceLayer})} />
              {reverse.target === "current"
                ? <NumberField id="tw-reverse-delta" label="允许温升" unit="°C" value={reverse.deltaTC}
                  onChange={value => updateReverse({deltaTC: value})} />
                : <NumberField id="tw-reverse-current" label="电流" unit="A" value={reverse.currentA}
                  onChange={value => updateReverse({currentA: value})} />}
            </div>
            <div className="tw-actions">
              <button type="submit" className="e-btn e-btn-primary">反向计算</button>
            </div>
            <p className="e-boundary">线宽按所选单位换算为 mil 后计算；内层结果按所选铜厚档位选取 IPC-2152 拟合系数。</p>
          </form>
        </section>
      </div>
      <section className="e-block tw-result" aria-labelledby="tw-result-title">
        <div className="e-block-head"><span className="e-block-no">03</span><h2 id="tw-result-title">计算结果</h2><span className="e-spacer" />
          <button type="button" className="e-btn" onClick={() => {setResult(null); setError("");}}>清空结果</button></div>
        <div className="e-block-body">
          {error && <p className="tw-error" role="alert">{error}</p>}
          <div role="status" aria-live="polite" aria-atomic="true">
            {!result && !error && <p className="e-block-note">填写参数后点击“计算最小线宽”或“反向计算”。</p>}
            {result && <>
              <p className="tw-result-name">{result.title} · 两种标准独立计算</p>
              <p className="tw-summary">{result.summary}</p>
            </>}
          </div>
          {result && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="走线计算结果表格，可横向滚动">
            <table className="e-result-table">
              <caption>{result.title}；{result.summary}</caption>
              <thead><tr><th scope="col">标准</th>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
              <tbody>{result.rows.map(row => <tr key={row.standard}>
                <td>{row.label}</td>
                {result.kind === "width" && <><td>{fmt(row.widthMm)}</td><td>{fmt(row.widthMils)}</td></>}
                {result.kind === "current" && <td>{fmt(row.currentA)}</td>}
                {result.kind === "rise" && <td>{fmt(row.deltaTC)}</td>}
                <td>{fmt(row.areaMm2)}</td>
                <td>{fmt(row.currentDensityAmm2)}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </div>
      </section>
      <footer className="e-page-foot"><span>公式仅用于估算 · IPC-2221 偏保守，IPC-2152 为公开闭合拟合</span><span>未覆盖脉冲/熔断、敷铜散热、过孔、邻近走线与高频效应；设计请留足裕量</span></footer>
    </div>
  </main>;
}
