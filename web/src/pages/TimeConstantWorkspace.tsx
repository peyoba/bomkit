import { useState, type FormEvent } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { formatSignificant, parseNonNegativeNumber, parsePositiveNumber } from "../lib/measure";
import {
  CAPACITANCE_UNITS, RESISTANCE_UNITS, TAU_MULTIPLES, TIME_UNITS, capacitanceToFarads,
  chargeProgress, chargeTimeToVoltage, chargeVoltage, cutoffFrequencyHz, dischargeProgress,
  dischargeTimeToVoltage, dischargeVoltage, formatCapacitance, formatFrequency, formatPercent,
  formatResistance, formatTime, formatVoltage, resistanceToOhms, riseTimeSeconds,
  settleTimeSeconds, timeConstantSeconds, timeToSeconds,
  type CapacitanceUnit, type ChargeMode, type ResistanceUnit, type SolveMode, type TimeUnit,
} from "../features/timeconstant/timeConstant";
import "../features/timeconstant/timeconstant.css";

const RESISTANCE_OPTIONS = RESISTANCE_UNITS.map(unit => ({value: unit.unit, label: unit.label}));
const CAPACITANCE_OPTIONS = CAPACITANCE_UNITS.map(unit => ({value: unit.unit, label: unit.label}));
const TIME_OPTIONS = TIME_UNITS.map(unit => ({value: unit.unit, label: `${unit.label}（${unit.symbol}）`}));
const CHARGE_OPTIONS = [
  {value: "charge", label: "充电（0 → Vs）"},
  {value: "discharge", label: "放电（V0 → 0）"},
];
const SOLVE_OPTIONS = [
  {value: "time_to_voltage", label: "给定时间 → 电压"},
  {value: "voltage_to_time", label: "给定目标电压 → 时间"},
];
const TAU_ROWS = TAU_MULTIPLES.map(multiples => ({
  multiples: `${multiples}τ`,
  charge: formatPercent(chargeProgress(multiples)),
  discharge: formatPercent(dischargeProgress(multiples)),
}));

type Mode = ChargeMode;
type Solve = SolveMode;
interface ValueWithUnit<U extends string> { value: string; unit: U }

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function TimeConstantWorkspace({active = true}: {active?: boolean}) {
  const [resistance, setResistance] = useState<ValueWithUnit<ResistanceUnit>>({value: "1", unit: "kohm"});
  const [capacitance, setCapacitance] = useState<ValueWithUnit<CapacitanceUnit>>({value: "100", unit: "nf"});
  const [chargeMode, setChargeMode] = useState<Mode>("charge");
  const [solveMode, setSolveMode] = useState<Solve>("time_to_voltage");
  const [voltage, setVoltage] = useState("5");
  const [time, setTime] = useState<ValueWithUnit<TimeUnit>>({value: "100", unit: "us"});
  const [targetVoltage, setTargetVoltage] = useState("3.3");
  const [result, setResult] = useState<{summary: string; rows: {label: string; value: string}[]} | null>(null);
  const [error, setError] = useState("");

  function run(event: FormEvent) {
    event.preventDefault();
    try {
      const ohms = resistanceToOhms(parsePositiveNumber(resistance.value, "电阻"), resistance.unit);
      const farads = capacitanceToFarads(parsePositiveNumber(capacitance.value, "电容"), capacitance.unit);
      const tau = timeConstantSeconds(ohms, farads);
      const supply = parsePositiveNumber(voltage, chargeMode === "charge" ? "电源电压" : "初始电压");
      const rows: {label: string; value: string}[] = [
        {label: "时间常数 τ = RC", value: formatTime(tau)},
        {label: "截止频率 f_c = 1/(2πτ)", value: formatFrequency(cutoffFrequencyHz(ohms, farads))},
        {label: "10–90% 上升时间", value: formatTime(riseTimeSeconds(tau))},
        {label: "5τ 稳定时间", value: formatTime(settleTimeSeconds(tau))},
      ];
      let detail: string;
      if (solveMode === "time_to_voltage") {
        const seconds = timeToSeconds(parseNonNegativeNumber(time.value, "经过时间"), time.unit);
        const value = chargeMode === "charge"
          ? chargeVoltage(supply, seconds, tau)
          : dischargeVoltage(supply, seconds, tau);
        const ratio = value / supply;
        rows.push({label: "经过时间 t", value: formatTime(seconds)});
        rows.push({label: chargeMode === "charge" ? "充电电压 V(t)" : "放电电压 V(t)", value: formatVoltage(value)});
        rows.push({label: chargeMode === "charge" ? "充电进度" : "剩余电压比例", value: formatPercent(ratio)});
        detail = `${chargeMode === "charge" ? "充电" : "放电"} ${formatTime(seconds)} 后 ${formatVoltage(value)}（${formatPercent(ratio)}）`;
      } else {
        const target = parseNonNegativeNumber(targetVoltage, "目标电压");
        const seconds = chargeMode === "charge"
          ? chargeTimeToVoltage(supply, target, tau)
          : dischargeTimeToVoltage(supply, target, tau);
        rows.push({label: "目标电压 Vt", value: formatVoltage(target)});
        rows.push({label: "达到目标所需时间 t", value: formatTime(seconds)});
        rows.push({label: "时间常数倍数 t / τ", value: `${formatSignificant(seconds / tau, 5)} τ`});
        detail = `${chargeMode === "charge" ? "充电" : "放电"}到 ${formatVoltage(target)} 需 ${formatTime(seconds)}`;
      }
      setResult({
        summary: `τ = ${formatTime(tau)} · R ${formatResistance(ohms)} · C ${formatCapacitance(farads)} · ${detail}`,
        rows,
      });
      setError("");
    } catch (cause) {
      setError(cleanMessage(cause, "计算失败，请检查输入。"));
      setResult(null);
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">RC TIME CONSTANT · 电容充放电</p><h1>电容时间常数计算器</h1>
          <p className="e-intro-copy">由电阻与电容计算时间常数 τ，并估算充电/放电电压、达到目标电压所需时间与 5τ 稳定时间。</p></div>
        <div className="e-intro-meta"><p>τ = R × C</p><p className="e-mono">V(t) = V∞ · (1 − e^(−t/τ))</p></div>
      </div>
      <div className="tc-grid">
        <div className="tc-main">
          <section className="e-block" aria-labelledby="tc-param-title">
            <div className="e-block-head"><span className="e-block-no">01</span><h2 id="tc-param-title">RC 时间常数与充放电</h2></div>
            <form className="e-block-body" onSubmit={run}>
              <div className="e-field-grid cols-2">
                <div className="tc-pair">
                  <NumberField id="tc-r" label="电阻 R" value={resistance.value}
                    onChange={value => setResistance(previous => ({...previous, value}))} />
                  <SelectField id="tc-r-unit" label="电阻单位" value={resistance.unit} options={RESISTANCE_OPTIONS}
                    onChange={value => setResistance(previous => ({...previous, unit: value as ResistanceUnit}))} />
                </div>
                <div className="tc-pair">
                  <NumberField id="tc-c" label="电容 C" value={capacitance.value}
                    onChange={value => setCapacitance(previous => ({...previous, value}))} />
                  <SelectField id="tc-c-unit" label="电容单位" value={capacitance.unit} options={CAPACITANCE_OPTIONS}
                    onChange={value => setCapacitance(previous => ({...previous, unit: value as CapacitanceUnit}))} />
                </div>
              </div>
              <div className="e-field-grid cols-2">
                <SelectField id="tc-charge-mode" label="充放电模式" value={chargeMode} options={CHARGE_OPTIONS}
                  onChange={value => setChargeMode(value as Mode)} />
                <SelectField id="tc-solve-mode" label="计算内容" value={solveMode} options={SOLVE_OPTIONS}
                  onChange={value => setSolveMode(value as Solve)} />
              </div>
              <div className="e-field-grid cols-2">
                <NumberField id="tc-voltage" label={chargeMode === "charge" ? "电源电压 Vs" : "初始电压 V0"}
                  value={voltage} onChange={setVoltage} />
                {solveMode === "time_to_voltage" ? <div className="tc-pair">
                  <NumberField id="tc-time" label="经过时间 t" value={time.value}
                    onChange={value => setTime(previous => ({...previous, value}))} />
                  <SelectField id="tc-time-unit" label="时间单位" value={time.unit} options={TIME_OPTIONS}
                    onChange={value => setTime(previous => ({...previous, unit: value as TimeUnit}))} />
                </div> : <NumberField id="tc-target" label="目标电压 Vt" value={targetVoltage} onChange={setTargetVoltage} />}
              </div>
              <div className="tc-actions"><button type="submit" className="e-btn e-btn-primary">计算</button></div>
              <p className="e-boundary">理想一阶 RC 模型：τ = R × C；充电 V(t) = Vs(1 − e^(−t/τ))，放电 V(t) = V0·e^(−t/τ)。未计信号源内阻、负载、元件容差、ESR 与漏电；充电目标电压须小于电源电压，放电目标电压须大于 0 且不高于初始电压。</p>
            </form>
          </section>
          <section className="e-block tc-result" aria-labelledby="tc-result-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="tc-result-title">时间常数结果</h2><span className="e-spacer" />
              <button type="button" className="e-btn" onClick={() => {setResult(null); setError("");}}>清空结果</button></div>
            <div className="e-block-body">
              {error && <p className="tc-error" role="alert">{error}</p>}
              <div role="status" aria-live="polite" aria-atomic="true">
                {!result && !error && <p className="e-block-note">填写参数后点击“计算”，结果会显示在这里。</p>}
                {result && <p className="tc-summary">{result.summary}</p>}
              </div>
              {result && <table className="e-result-table tc-table">
                <caption>{result.summary}</caption>
                <thead><tr><th scope="col">指标</th><th scope="col">数值</th></tr></thead>
                <tbody>{result.rows.map(row => <tr key={row.label}>
                  <th scope="row">{row.label}</th><td>{row.value}</td>
                </tr>)}</tbody>
              </table>}
            </div>
          </section>
        </div>
        <div className="tc-side">
          <section className="e-block" aria-labelledby="tc-reference-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="tc-reference-title">τ 倍数速查</h2></div>
            <div className="e-block-body">
              <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="τ 倍数速查表格，可横向滚动">
                <table className="e-result-table tc-reference">
                  <caption>经过整数倍 τ 后的充电进度与放电剩余比例</caption>
                  <thead><tr><th scope="col">倍数</th><th scope="col">充电进度</th><th scope="col">放电剩余</th></tr></thead>
                  <tbody>
                    {TAU_ROWS.map(row => <tr key={row.multiples}>
                      <th scope="row">{row.multiples}</th><td>{row.charge}</td><td>{row.discharge}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
          <section className="e-block" aria-labelledby="tc-formula-title">
            <div className="e-block-head"><span className="e-block-no">04</span><h2 id="tc-formula-title">时间常数公式与说明</h2></div>
            <div className="e-block-body">
              <p className="tc-equation e-mono">τ = R × C</p>
              <ul className="tc-formulas">
                <li><strong>充电</strong>：V(t) = Vs·(1 − e^(−t/τ))；t = −τ·ln(1 − Vt/Vs)</li>
                <li><strong>放电</strong>：V(t) = V0·e^(−t/τ)；t = −τ·ln(Vt/V0)</li>
                <li><strong>进度</strong>：1τ 约 63.2%，5τ 约 99.3%；10–90% 上升时间 ≈ 2.197τ</li>
                <li><strong>截止频率</strong>：f_c = 1/(2πτ)</li>
              </ul>
              <p className="e-boundary">τ 由理想 R × C 得出；实际电路还需考虑电源内阻、负载、电容容差、ESR、介质吸收与漏电。</p>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>理想一阶 RC 模型 · 未计信号源内阻、负载、ESR 与漏电</span><span>τ = RC；5τ 约 99.3% 充电完成</span></footer>
    </div>
  </main>;
}
