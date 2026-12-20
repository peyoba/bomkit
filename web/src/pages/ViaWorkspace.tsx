import { useState, type FormEvent } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { parseIntegerInput, parsePositiveNumber } from "../lib/measure";
import {
  VIA_MODELS, VIA_MODES, formatArea, formatCurrentA, formatCurrentDensity, formatDeltaTC,
  formatHoleDiameter, formatLength, formatPlating, formatPower, formatResistance, formatVoltage,
  forwardViaResult, lengthToMils, mmFromMils, platingToMils, reverseViaResult, umFromMils,
  type LengthUnit, type PlatingUnit, type ViaModel, type ViaMode, type ViaResult,
} from "../features/via/viaCurrent";
import "../features/via/via.css";

const MODE_OPTIONS = VIA_MODES.map(mode => ({value: mode.value, label: mode.label}));
const MODEL_OPTIONS = VIA_MODELS.map(model => ({value: model.model, label: model.label}));
const LENGTH_UNIT_OPTIONS = [
  {value: "mm", label: "毫米（mm）"},
  {value: "mil", label: "密耳（mil）"},
];
const PLATING_UNIT_OPTIONS = [
  {value: "um", label: "微米（µm）"},
  {value: "mil", label: "密耳（mil）"},
];

interface ValueWithUnit<U extends string> { value: string; unit: U }

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function ViaWorkspace({active = true}: {active?: boolean}) {
  const [mode, setMode] = useState<ViaMode>("forward");
  const [model, setModel] = useState<ViaModel>("internal");
  const [diameter, setDiameter] = useState<ValueWithUnit<LengthUnit>>({value: "0.3", unit: "mm"});
  const [plating, setPlating] = useState<ValueWithUnit<PlatingUnit>>({value: "25", unit: "um"});
  const [length, setLength] = useState<ValueWithUnit<LengthUnit>>({value: "1.6", unit: "mm"});
  const [count, setCount] = useState("1");
  const [deltaTC, setDeltaTC] = useState("10");
  const [currentA, setCurrentA] = useState("1");
  const [result, setResult] = useState<{title: string; summary: string; rows: {label: string; value: string}[]} | null>(null);
  const [error, setError] = useState("");

  function run(event: FormEvent) {
    event.preventDefault();
    try {
      const holeMils = lengthToMils(parsePositiveNumber(diameter.value, "成品孔径"), diameter.unit);
      const platingMils = platingToMils(parsePositiveNumber(plating.value, "镀铜厚度"), plating.unit);
      const lengthMils = lengthToMils(parsePositiveNumber(length.value, "过孔长度"), length.unit);
      const countValue = parseIntegerInput(count, "过孔数量");
      if (countValue < 1) throw new Error("过孔数量必须是大于或等于 1 的整数。");
      const geometry = {holeDiameterMils: holeMils, platingMils, lengthMils, count: countValue, model};
      const baseSummary = `孔径 ${formatHoleDiameter(mmFromMils(holeMils))} · 镀铜 ${formatPlating(umFromMils(platingMils))}`
        + ` · 板厚 ${formatLength(mmFromMils(lengthMils))} · ${countValue} 孔 · ${model === "internal" ? "内层" : "外层"}`;
      let value: ViaResult;
      let title: string;
      let summary: string;
      if (mode === "forward") {
        const rise = parsePositiveNumber(deltaTC, "允许温升");
        value = forwardViaResult({...geometry, deltaTC: rise});
        title = "最大载流";
        summary = `${baseSummary} · 允许温升 ${formatDeltaTC(rise)}`;
      } else {
        const current = parsePositiveNumber(currentA, "总电流");
        value = reverseViaResult({...geometry, currentA: current});
        title = "预计温升";
        summary = `${baseSummary} · 总电流 ${formatCurrentA(current)}`;
      }
      const rows = mode === "forward" ? [
        {label: "单孔铜截面积", value: formatArea(value.areaMil2)},
        {label: "单孔最大载流", value: formatCurrentA(value.currentPerViaA)},
        {label: `总最大载流（${countValue} 孔）`, value: formatCurrentA(value.totalCurrentA)},
        {label: "单孔电流密度", value: formatCurrentDensity(value.currentDensityAmm2)},
        {label: "单孔电阻", value: formatResistance(value.singleResistanceOhms)},
        {label: `总电阻（${countValue} 孔）`, value: formatResistance(value.totalResistanceOhms)},
        {label: "满载压降", value: formatVoltage(value.voltageDropV)},
        {label: "满载功耗", value: formatPower(value.powerW)},
      ] : [
        {label: "单孔铜截面积", value: formatArea(value.areaMil2)},
        {label: `单孔电流（总电流 / ${countValue}）`, value: formatCurrentA(value.currentPerViaA)},
        {label: "预计温升 ΔT", value: formatDeltaTC(value.deltaTC)},
        {label: "单孔电流密度", value: formatCurrentDensity(value.currentDensityAmm2)},
        {label: "单孔电阻", value: formatResistance(value.singleResistanceOhms)},
        {label: `总电阻（${countValue} 孔）`, value: formatResistance(value.totalResistanceOhms)},
        {label: "压降", value: formatVoltage(value.voltageDropV)},
        {label: "功耗", value: formatPower(value.powerW)},
      ];
      setResult({title, summary, rows});
      setError("");
    } catch (cause) {
      setError(cleanMessage(cause, "计算失败，请检查输入。"));
      setResult(null);
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">VIA CURRENT · 过孔载流与温升估算</p><h1>PCB 过孔载流计算器</h1>
          <p className="e-intro-copy">按成品孔径、孔壁镀铜与过孔数量，估算单孔/总最大载流、预计温升、直流电阻、压降与功耗。</p></div>
        <div className="e-intro-meta"><p>I = k · ΔT^0.44 · A^0.725</p><p className="e-mono">A = π · t · (D + t)</p></div>
      </div>
      <div className="via-grid">
        <div className="via-main">
          <section className="e-block" aria-labelledby="via-param-title">
            <div className="e-block-head"><span className="e-block-no">01</span><h2 id="via-param-title">过孔参数与计算</h2></div>
            <form className="e-block-body" onSubmit={run}>
              <div className="e-field-grid cols-2">
                <SelectField id="via-mode" label="计算模式" value={mode} options={MODE_OPTIONS}
                  onChange={value => setMode(value as ViaMode)} />
                <SelectField id="via-model" label="计算模型" value={model} options={MODEL_OPTIONS}
                  onChange={value => setModel(value as ViaModel)} />
              </div>
              <div className="e-field-grid cols-2">
                <div className="via-pair">
                  <NumberField id="via-diameter" label="成品孔径 D" value={diameter.value}
                    onChange={value => setDiameter(previous => ({...previous, value}))} />
                  <SelectField id="via-diameter-unit" label="孔径单位" value={diameter.unit} options={LENGTH_UNIT_OPTIONS}
                    onChange={value => setDiameter(previous => ({...previous, unit: value as LengthUnit}))} />
                </div>
                <div className="via-pair">
                  <NumberField id="via-plating" label="镀铜厚度 t" value={plating.value}
                    onChange={value => setPlating(previous => ({...previous, value}))} />
                  <SelectField id="via-plating-unit" label="镀铜单位" value={plating.unit} options={PLATING_UNIT_OPTIONS}
                    onChange={value => setPlating(previous => ({...previous, unit: value as PlatingUnit}))} />
                </div>
              </div>
              <div className="e-field-grid cols-2">
                <div className="via-pair">
                  <NumberField id="via-length" label="过孔长度 L" value={length.value}
                    onChange={value => setLength(previous => ({...previous, value}))} />
                  <SelectField id="via-length-unit" label="长度单位" value={length.unit} options={LENGTH_UNIT_OPTIONS}
                    onChange={value => setLength(previous => ({...previous, unit: value as LengthUnit}))} />
                </div>
                <NumberField id="via-count" label="过孔数量 N" value={count} onChange={setCount} />
              </div>
              <div className="via-single">
                {mode === "forward"
                  ? <NumberField id="via-delta" label="允许温升 ΔT" unit="°C" value={deltaTC} onChange={setDeltaTC} />
                  : <NumberField id="via-current" label="总电流 I" unit="A" value={currentA} onChange={setCurrentA} />}
              </div>
              <div className="via-actions"><button type="submit" className="e-btn e-btn-primary">计算</button></div>
              <p className="e-boundary">孔壁铜截面积按圆环 π·t·(D+t) 计算；载流采用 IPC-2221 经验式 I = k·ΔT^0.44·A^0.725 套用该截面积，内层 k = 0.024、外层 k = 0.048。IPC-2221 未单独规定过孔载流公式，本结果为保守截面类比估算，未计焊盘/铺铜散热、脉冲/熔断、热循环与电迁移；过孔电阻按 20 °C 铜 ρ = 1.724e-8 Ω·m 计算。</p>
            </form>
          </section>
          <section className="e-block via-result" aria-labelledby="via-result-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="via-result-title">过孔计算结果</h2><span className="e-spacer" />
              <button type="button" className="e-btn" onClick={() => {setResult(null); setError("");}}>清空结果</button></div>
            <div className="e-block-body">
              {error && <p className="via-error" role="alert">{error}</p>}
              <div role="status" aria-live="polite" aria-atomic="true">
                {!result && !error && <p className="e-block-note">填写参数后点击“计算”。</p>}
                {result && <>
                  <p className="via-result-name">{result.title} · IPC-2221 过孔截面估算</p>
                  <p className="via-summary">{result.summary}</p>
                </>}
              </div>
              {result && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="过孔计算结果表格，可横向滚动">
                <table className="e-result-table via-table">
                  <caption>{result.title}；{result.summary}</caption>
                  <thead><tr><th scope="col">指标</th><th scope="col">数值</th></tr></thead>
                  <tbody>{result.rows.map(row => <tr key={row.label}>
                    <th scope="row">{row.label}</th><td>{row.value}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
            </div>
          </section>
        </div>
        <div className="via-side">
          <section className="e-block" aria-labelledby="via-formula-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="via-formula-title">过孔公式与说明</h2></div>
            <div className="e-block-body">
              <p className="via-equation e-mono">A = π · t · (D + t)</p>
              <ul className="via-formulas">
                <li><strong>孔壁截面积</strong>：D 为成品孔内径，t 为镀铜厚度；A 单位 mil²</li>
                <li><strong>载流</strong>：I = k · ΔT^0.44 · A^0.725；内层 k = 0.024，外层 k = 0.048</li>
                <li><strong>温升</strong>：ΔT = (I / (k · A^0.725))^(1/0.44)</li>
                <li><strong>电阻</strong>：R = ρ · L / A，ρ = 1.724e-8 Ω·m（20 °C 铜）</li>
                <li><strong>多孔并联</strong>：总载流 × N，总电阻 ÷ N，单孔电流 = 总电流 / N</li>
              </ul>
              <p className="e-boundary">常见孔壁镀铜 18～25 µm（1 oz ≈ 35 µm）；IPC-2221 未单独规定过孔载流，本工具为保守截面类比，实际设计请结合铺铜散热、温升实测与工艺能力留足裕量。</p>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>IPC-2221 过孔截面类比估算 · 未计焊盘/铺铜散热与脉冲/熔断</span><span>内层 k = 0.024 更保守；外层 k = 0.048</span></footer>
    </div>
  </main>;
}
