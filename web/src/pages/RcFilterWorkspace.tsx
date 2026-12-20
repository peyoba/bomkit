import { useState, type FormEvent } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { formatSignificant, parsePositiveNumber } from "../lib/measure";
import {
  CAPACITANCE_UNITS, FREQUENCY_UNITS, RESISTANCE_UNITS, capacitanceForCutoff,
  capacitanceToFarads, cutoffFrequencyHz, formatCapacitance, formatFrequency, formatResistance,
  formatSigned, formatTime, frequencyToHertz, rcResponse, resistanceForCutoff, resistanceToOhms,
  riseTimeSeconds, timeConstantSeconds,
  type CapacitanceUnit, type FrequencyUnit, type RcFilterType, type ResistanceUnit,
} from "../features/rcfilter/rcFilter";
import "../features/rcfilter/rcfilter.css";

const FILTER_OPTIONS = [
  {value: "lowpass", label: "低通（LPF）"},
  {value: "highpass", label: "高通（HPF）"},
];
const MODE_OPTIONS = [
  {value: "rc", label: "已知 R、C → 截止频率"},
  {value: "fc_r", label: "已知 f_c、R → 电容 C"},
  {value: "fc_c", label: "已知 f_c、C → 电阻 R"},
];
const RESISTANCE_OPTIONS = RESISTANCE_UNITS.map(unit => ({value: unit.unit, label: unit.label}));
const CAPACITANCE_OPTIONS = CAPACITANCE_UNITS.map(unit => ({value: unit.unit, label: unit.label}));
const FREQUENCY_OPTIONS = FREQUENCY_UNITS.map(unit => ({value: unit.unit, label: unit.label}));

type Mode = "rc" | "fc_r" | "fc_c";
interface ValueWithUnit<U extends string> { value: string; unit: U }

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function RcFilterWorkspace({active = true}: {active?: boolean}) {
  const [filterType, setFilterType] = useState<RcFilterType>("lowpass");
  const [mode, setMode] = useState<Mode>("rc");
  const [resistance, setResistance] = useState<ValueWithUnit<ResistanceUnit>>({value: "1", unit: "kohm"});
  const [capacitance, setCapacitance] = useState<ValueWithUnit<CapacitanceUnit>>({value: "100", unit: "nf"});
  const [cutoff, setCutoff] = useState<ValueWithUnit<FrequencyUnit>>({value: "1.5915", unit: "khz"});
  const [signal, setSignal] = useState<ValueWithUnit<FrequencyUnit>>({value: "", unit: "khz"});
  const [result, setResult] = useState<{summary: string; rows: {label: string; value: string}[]} | null>(null);
  const [error, setError] = useState("");

  function run(event: FormEvent) {
    event.preventDefault();
    try {
      let ohms: number;
      let farads: number;
      let modeSummary: string;
      if (mode === "rc") {
        ohms = resistanceToOhms(parsePositiveNumber(resistance.value, "电阻"), resistance.unit);
        farads = capacitanceToFarads(parsePositiveNumber(capacitance.value, "电容"), capacitance.unit);
        modeSummary = `R ${formatResistance(ohms)} · C ${formatCapacitance(farads)}`;
      } else if (mode === "fc_r") {
        const target = frequencyToHertz(parsePositiveNumber(cutoff.value, "目标截止频率"), cutoff.unit);
        ohms = resistanceToOhms(parsePositiveNumber(resistance.value, "电阻"), resistance.unit);
        farads = capacitanceForCutoff(target, ohms);
        modeSummary = `目标 f_c ${formatFrequency(target)} · R ${formatResistance(ohms)} → C ${formatCapacitance(farads)}`;
      } else {
        const target = frequencyToHertz(parsePositiveNumber(cutoff.value, "目标截止频率"), cutoff.unit);
        farads = capacitanceToFarads(parsePositiveNumber(capacitance.value, "电容"), capacitance.unit);
        ohms = resistanceForCutoff(target, farads);
        modeSummary = `目标 f_c ${formatFrequency(target)} · C ${formatCapacitance(farads)} → R ${formatResistance(ohms)}`;
      }
      const fcHz = cutoffFrequencyHz(ohms, farads);
      const tau = timeConstantSeconds(ohms, farads);
      const rows: {label: string; value: string}[] = [];
      if (mode === "fc_r") rows.push({label: "所需电容 C", value: formatCapacitance(farads)});
      if (mode === "fc_c") rows.push({label: "所需电阻 R", value: formatResistance(ohms)});
      rows.push({label: "截止频率 f_c", value: formatFrequency(fcHz)});
      rows.push({label: "角频率 ω_c", value: `${formatSignificant(2 * Math.PI * fcHz, 5)} rad/s`});
      rows.push({label: "时间常数 τ = RC", value: formatTime(tau)});
      if (filterType === "lowpass") {
        rows.push({label: "10–90% 上升时间（低通阶跃）", value: formatTime(riseTimeSeconds(tau))});
      }
      let signalSummary = "";
      if (signal.value.trim() !== "") {
        const signalHz = frequencyToHertz(parsePositiveNumber(signal.value, "信号频率"), signal.unit);
        const response = rcResponse(filterType, signalHz, fcHz);
        signalSummary = ` · 信号 ${formatFrequency(signalHz)}`;
        rows.push({label: "信号频率 f", value: formatFrequency(signalHz)});
        rows.push({label: "相对频率 f / f_c", value: formatSignificant(response.frequencyRatio, 5)});
        rows.push({label: "幅值增益 |H|", value: `${formatSignificant(response.magnitude, 5)} V/V`});
        rows.push({label: "增益", value: `${formatSigned(response.gainDb, 5)} dB`});
        rows.push({label: "衰减", value: `${formatSignificant(response.attenuationDb, 5)} dB`});
        rows.push({label: "相移（输出相对输入）", value: `${formatSigned(response.phaseDeg, 5)}°`});
      }
      const filterName = filterType === "lowpass" ? "低通" : "高通";
      setResult({
        summary: `${filterName} · ${modeSummary} · f_c ${formatFrequency(fcHz)}${signalSummary}`,
        rows,
      });
      setError("");
    } catch (cause) {
      setError(cleanMessage(cause, "计算失败，请检查输入。"));
      setResult(null);
    }
  }

  function resistancePair() {
    return <div className="rcf-pair">
      <NumberField id="rcf-r" label="电阻 R" value={resistance.value}
        onChange={value => setResistance(previous => ({...previous, value}))} />
      <SelectField id="rcf-r-unit" label="电阻单位" value={resistance.unit} options={RESISTANCE_OPTIONS}
        onChange={value => setResistance(previous => ({...previous, unit: value as ResistanceUnit}))} />
    </div>;
  }

  function capacitancePair() {
    return <div className="rcf-pair">
      <NumberField id="rcf-c" label="电容 C" value={capacitance.value}
        onChange={value => setCapacitance(previous => ({...previous, value}))} />
      <SelectField id="rcf-c-unit" label="电容单位" value={capacitance.unit} options={CAPACITANCE_OPTIONS}
        onChange={value => setCapacitance(previous => ({...previous, unit: value as CapacitanceUnit}))} />
    </div>;
  }

  function cutoffPair() {
    return <div className="rcf-pair">
      <NumberField id="rcf-fc" label="目标截止频率 f_c" value={cutoff.value}
        onChange={value => setCutoff(previous => ({...previous, value}))} />
      <SelectField id="rcf-fc-unit" label="截止频率单位" value={cutoff.unit} options={FREQUENCY_OPTIONS}
        onChange={value => setCutoff(previous => ({...previous, unit: value as FrequencyUnit}))} />
    </div>;
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">RC FILTER · 一阶低通 / 高通</p><h1>RC 滤波器计算器</h1>
          <p className="e-intro-copy">计算一阶 RC 低通/高通滤波器的截止频率与时间常数，查看指定频率下的幅值增益、衰减与相移，或按目标截止频率反算 R、C。</p></div>
        <div className="e-intro-meta"><p>f_c = 1 / (2πRC)</p><p className="e-mono">LPF · HPF · −3 dB</p></div>
      </div>
      <div className="rcf-grid">
        <section className="e-block" aria-labelledby="rcf-param-title">
          <div className="e-block-head"><span className="e-block-no">01</span><h2 id="rcf-param-title">滤波器参数与计算</h2></div>
          <form className="e-block-body" onSubmit={run}>
            <div className="e-field-grid cols-2">
              <SelectField id="rcf-type" label="滤波器类型" value={filterType} options={FILTER_OPTIONS}
                onChange={value => setFilterType(value as RcFilterType)} />
              <SelectField id="rcf-mode" label="计算模式" value={mode} options={MODE_OPTIONS}
                onChange={value => setMode(value as Mode)} />
            </div>
            <div className="e-field-grid cols-2">
              {mode === "rc" && <>{resistancePair()}{capacitancePair()}</>}
              {mode === "fc_r" && <>{cutoffPair()}{resistancePair()}</>}
              {mode === "fc_c" && <>{cutoffPair()}{capacitancePair()}</>}
            </div>
            <div className="rcf-pair rcf-signal">
              <NumberField id="rcf-signal" label="信号频率 f（可选）" value={signal.value} placeholder="例如 10"
                onChange={value => setSignal(previous => ({...previous, value}))} />
              <SelectField id="rcf-signal-unit" label="信号频率单位" value={signal.unit} options={FREQUENCY_OPTIONS}
                onChange={value => setSignal(previous => ({...previous, unit: value as FrequencyUnit}))} />
            </div>
            <div className="rcf-actions">
              <button type="submit" className="e-btn e-btn-primary">计算</button>
            </div>
            <p className="e-boundary">理想一阶 RC 网络，未计信号源内阻、负载、元件容差与寄生参数。截止频率为 −3 dB 点（|H| = 1/√2）；相移为输出相对输入的相位；信号频率留空则只计算截止频率与时间常数。</p>
          </form>
        </section>
        <section className="e-block" aria-labelledby="rcf-formula-title">
          <div className="e-block-head"><span className="e-block-no">02</span><h2 id="rcf-formula-title">公式与说明</h2></div>
          <div className="e-block-body">
            <p className="rcf-equation e-mono">f_c = 1 / (2πRC)</p>
            <ul className="rcf-formulas">
              <li><strong>低通 LPF</strong>：|H| = 1 / √(1 + (f/f_c)²)，相移 = −atan(f/f_c)</li>
              <li><strong>高通 HPF</strong>：|H| = (f/f_c) / √(1 + (f/f_c)²)，相移 = atan(f_c/f)</li>
              <li><strong>时间常数</strong>：τ = RC；低通阶跃 10–90% 上升时间 ≈ 2.197τ</li>
              <li><strong>设计反算</strong>：C = 1/(2π f_c R)，R = 1/(2π f_c C)</li>
            </ul>
            <p className="e-boundary">截止频率处 |H| = 0.7071（−3.01 dB）；低通相移为 0 ～ −90°，高通相移为 +90° ～ 0°。</p>
          </div>
        </section>
      </div>
      <section className="e-block rcf-result" aria-labelledby="rcf-result-title">
        <div className="e-block-head"><span className="e-block-no">03</span><h2 id="rcf-result-title">计算结果</h2><span className="e-spacer" />
          <button type="button" className="e-btn" onClick={() => {setResult(null); setError("");}}>清空结果</button></div>
        <div className="e-block-body">
          {error && <p className="rcf-error" role="alert">{error}</p>}
          <div role="status" aria-live="polite" aria-atomic="true">
            {!result && !error && <p className="e-block-note">填写参数后点击“计算”，结果会显示在这里。</p>}
            {result && <p className="rcf-summary">{result.summary}</p>}
          </div>
          {result && <table className="e-result-table rcf-table">
            <caption>{result.summary}</caption>
            <thead><tr><th scope="col">指标</th><th scope="col">数值</th></tr></thead>
            <tbody>{result.rows.map(row => <tr key={row.label}>
              <th scope="row">{row.label}</th><td>{row.value}</td>
            </tr>)}</tbody>
          </table>}
        </div>
      </section>
      <footer className="e-page-foot"><span>理想一阶 RC 网络 · 未计信号源内阻、负载、元件容差与寄生参数</span><span>截止频率为 −3 dB 点；相移为输出相对输入</span></footer>
    </div>
  </main>;
}
