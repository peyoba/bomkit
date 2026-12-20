import { useState } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { formatSignificant, parsePositiveNumber } from "../lib/measure";
import {
  FREQUENCY_UNITS, MEDIA, REFERENCE_FREQUENCIES_HZ, SPEED_OF_LIGHT_MPS, WAVELENGTH_UNITS,
  formatFrequency, formatPeriod, formatSpeed, formatVelocityFactor, formatWavelength,
  frequencyFromWavelength, frequencyToHertz, hertzToFrequency, metersToWavelength, periodSeconds,
  waveSpeedMps, wavelengthFromFrequency, wavelengthToMeters,
  type FrequencyUnit, type Medium, type WavelengthUnit,
} from "../features/wave/waveConverter";
import "../features/wave/wave.css";

const FREQUENCY_OPTIONS = FREQUENCY_UNITS.map(definition => ({
  value: definition.unit,
  label: `${definition.label}（${definition.symbol}）`,
}));
const WAVELENGTH_OPTIONS = WAVELENGTH_UNITS.map(definition => ({
  value: definition.unit,
  label: `${definition.label}（${definition.symbol}）`,
}));
const MEDIUM_OPTIONS = MEDIA.map(definition => ({value: definition.medium, label: definition.label}));
const INPUT_TYPE_OPTIONS = [
  {value: "frequency", label: "频率 f → 波长 λ"},
  {value: "wavelength", label: "波长 λ → 频率 f"},
];
const REFERENCE_ROWS = REFERENCE_FREQUENCIES_HZ.map(hz => ({
  frequency: formatFrequency(hz),
  wavelength: formatWavelength(wavelengthFromFrequency(hz, SPEED_OF_LIGHT_MPS)),
}));

type InputMode = "frequency" | "wavelength";
interface ValueWithUnit<U extends string> { value: string; unit: U }

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function WaveWorkspace({active = true}: {active?: boolean}) {
  const [mode, setMode] = useState<InputMode>("frequency");
  const [frequency, setFrequency] = useState<ValueWithUnit<FrequencyUnit>>({value: "100", unit: "mhz"});
  const [wavelength, setWavelength] = useState<ValueWithUnit<WavelengthUnit>>({value: "3", unit: "m"});
  const [medium, setMedium] = useState<Medium>("vacuum");
  const [customSpeed, setCustomSpeed] = useState("200000000");

  let conversion: {summary: string; rows: {key: string; label: string; value: string}[]} | null = null;
  let inputError = "";
  const activeValue = mode === "frequency" ? frequency.value : wavelength.value;
  if (activeValue.trim() !== "") {
    try {
      const speed = waveSpeedMps(medium, medium === "custom" ? parsePositiveNumber(customSpeed, "自定义波速") : undefined);
      let hz: number;
      let meters: number;
      if (mode === "frequency") {
        hz = frequencyToHertz(parsePositiveNumber(frequency.value, "频率"), frequency.unit);
        meters = wavelengthFromFrequency(hz, speed);
      } else {
        meters = wavelengthToMeters(parsePositiveNumber(wavelength.value, "波长"), wavelength.unit);
        hz = frequencyFromWavelength(meters, speed);
      }
      const rows = [
        ...FREQUENCY_UNITS.map(definition => ({
          key: `f-${definition.unit}`,
          label: `频率（${definition.symbol}）`,
          value: `${formatSignificant(hertzToFrequency(hz, definition.unit), 8)} ${definition.symbol}`,
        })),
        ...WAVELENGTH_UNITS.map(definition => ({
          key: `w-${definition.unit}`,
          label: `波长（${definition.symbol}）`,
          value: `${formatSignificant(metersToWavelength(meters, definition.unit), 8)} ${definition.symbol}`,
        })),
        {key: "period", label: "周期 T = 1/f", value: formatPeriod(periodSeconds(hz))},
      ];
      const suffix = `（v = ${formatSpeed(speed)}，${formatVelocityFactor(speed)}）`;
      conversion = {
        summary: mode === "frequency"
          ? `${formatFrequency(hz)} → λ = ${formatWavelength(meters)}${suffix}`
          : `${formatWavelength(meters)} → f = ${formatFrequency(hz)}${suffix}`,
        rows,
      };
    } catch (cause) {
      inputError = cleanMessage(cause, "换算失败，请检查输入。");
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">WAVELENGTH / FREQUENCY · λ = v / f</p><h1>波长与频率换算器</h1>
          <p className="e-intro-copy">按波速在频率与波长之间双向换算，支持真空光速、同轴/微带速度因子与自定义波速。</p></div>
        <div className="e-intro-meta"><p>λ = v / f　f = v / λ</p><p className="e-mono">c = 299792458 m/s</p></div>
      </div>
      <div className="wf-grid">
        <div className="wf-main">
          <section className="e-block" aria-labelledby="wf-param-title">
            <div className="e-block-head"><span className="e-block-no">01</span><h2 id="wf-param-title">波长与频率换算</h2></div>
            <div className="e-block-body">
              <div className="e-field-grid cols-2">
                <SelectField id="wf-mode" label="输入类型" value={mode} options={INPUT_TYPE_OPTIONS}
                  onChange={value => setMode(value as InputMode)} />
                <SelectField id="wf-medium" label="传播介质" value={medium} options={MEDIUM_OPTIONS}
                  onChange={value => setMedium(value as Medium)} />
              </div>
              {mode === "frequency" ? <div className="wf-input-row">
                <NumberField id="wf-value" label="频率 f" value={frequency.value}
                  onChange={value => setFrequency(previous => ({...previous, value}))} />
                <SelectField id="wf-unit" label="频率单位" value={frequency.unit} options={FREQUENCY_OPTIONS}
                  onChange={value => setFrequency(previous => ({...previous, unit: value as FrequencyUnit}))} />
              </div> : <div className="wf-input-row">
                <NumberField id="wf-value" label="波长 λ" value={wavelength.value}
                  onChange={value => setWavelength(previous => ({...previous, value}))} />
                <SelectField id="wf-unit" label="波长单位" value={wavelength.unit} options={WAVELENGTH_OPTIONS}
                  onChange={value => setWavelength(previous => ({...previous, unit: value as WavelengthUnit}))} />
              </div>}
              {medium === "custom" && <div className="wf-input-row">
                <NumberField id="wf-custom-speed" label="自定义波速 v（m/s）" value={customSpeed} onChange={setCustomSpeed} />
              </div>}
              <p className="e-boundary">输入数值与单位后立即换算；频率与波长必须大于 0。真空/空气使用精确光速 c = 299792458 m/s，介质使用 v = c × VF；自定义波速以 m/s 输入。仅单一介质中的理想平面波，未计色散、波导截止、阻抗与反射。</p>
              <div role="status" aria-live="polite" aria-atomic="true">
                {conversion && <p className="wf-summary">{conversion.summary}</p>}
                {!conversion && !inputError && <p className="e-block-note">输入频率或波长后立即显示换算结果。</p>}
              </div>
              {inputError && <p className="wf-error" role="alert">{inputError}</p>}
            </div>
          </section>
          <section className="e-block wf-result" aria-labelledby="wf-result-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="wf-result-title">换算结果</h2></div>
            <div className="e-block-body">
              {conversion && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="波长与频率换算结果表格，可横向滚动">
                <table className="e-result-table wf-table">
                  <caption>{conversion.summary}</caption>
                  <thead><tr><th scope="col">项目</th><th scope="col">数值</th></tr></thead>
                  <tbody>{conversion.rows.map(row => <tr key={row.key}>
                    <th scope="row">{row.label}</th><td>{row.value}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
              {!conversion && !inputError && <p className="e-block-note">填写有效数值后，这里会列出各频率/波长单位与周期。</p>}
            </div>
          </section>
        </div>
        <div className="wf-side">
          <section className="e-block" aria-labelledby="wf-reference-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="wf-reference-title">常用频率波长速查</h2></div>
            <div className="e-block-body">
              <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="常用频率波长速查表格，可横向滚动">
                <table className="e-result-table wf-reference">
                  <caption>真空 / 空气（c）常用频率对应波长</caption>
                  <thead><tr><th scope="col">频率</th><th scope="col">真空波长</th></tr></thead>
                  <tbody>{REFERENCE_ROWS.map(row => <tr key={row.frequency}>
                    <th scope="row">{row.frequency}</th><td>{row.wavelength}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </div>
          </section>
          <section className="e-block" aria-labelledby="wf-formula-title">
            <div className="e-block-head"><span className="e-block-no">04</span><h2 id="wf-formula-title">波长频率公式与说明</h2></div>
            <div className="e-block-body">
              <p className="wf-equation e-mono">λ = v / f　⇄　f = v / λ</p>
              <ul className="wf-formulas">
                <li><strong>真空 / 空气</strong>：v = c = 299792458 m/s；λ = c / f</li>
                <li><strong>介质</strong>：v = c × VF；λ = c·VF / f</li>
                <li><strong>周期</strong>：T = 1 / f</li>
                <li><strong>预设</strong>：同轴电缆 VF 0.66；微带线 / PCB VF 0.50；也可输入自定义波速</li>
              </ul>
              <p className="e-boundary">VF 为相对真空光速的速度因子；不同线缆与叠层需以数据手册或场求解器为准。</p>
            </div>
          </section>
        </div>
        </div>
      <footer className="e-page-foot"><span>理想平面波 · 单一介质 · 未计色散、波导截止与反射</span><span>c = 299792458 m/s；λ = v / f</span></footer>
    </div>
  </main>;
}
