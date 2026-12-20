import { useState } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { parseNumberInput } from "../lib/measure";
import {
  POWER_REFERENCE_DBM, POWER_UNITS, convertPower, formatPower, type PowerUnit,
} from "../features/power/powerConverter";
import "../features/power/power.css";

const UNIT_OPTIONS = POWER_UNITS.map(definition => ({
  value: definition.unit,
  label: `${definition.label}（${definition.symbol}）`,
}));

const REFERENCE_ROWS = POWER_REFERENCE_DBM.map(dbm => {
  const result = convertPower(dbm, "dbm");
  return {
    dbm: formatPower(result.dbm, "dbm"),
    dbw: formatPower(result.dbw, "dbw"),
    mw: formatPower(result.mw, "mw"),
    w: formatPower(result.w, "w"),
  };
});

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function PowerWorkspace({active = true}: {active?: boolean}) {
  const [unit, setUnit] = useState<PowerUnit>("w");
  const [text, setText] = useState("1");

  let conversion: {
    summary: string;
    rows: {unit: PowerUnit; label: string; symbol: string; value: string}[];
  } | null = null;
  let inputError = "";
  if (text.trim() !== "") {
    try {
      const value = parseNumberInput(text, "功率");
      const result = convertPower(value, unit);
      conversion = {
        summary: `${formatPower(result.w, "w")} = ${formatPower(result.mw, "mw")}`
          + ` = ${formatPower(result.dbw, "dbw")} = ${formatPower(result.dbm, "dbm")}`,
        rows: POWER_UNITS.map(definition => ({
          unit: definition.unit,
          label: definition.label,
          symbol: definition.symbol,
          value: formatPower(result[definition.unit], definition.unit),
        })),
      };
    } catch (cause) {
      inputError = cleanMessage(cause, "换算失败，请检查输入。");
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">POWER CONVERTER · 功率单位换算</p><h1>W、dBW 与 dBm 转换计算器</h1>
          <p className="e-intro-copy">在瓦（W）、毫瓦（mW）、dBW 与 dBm 之间实时换算，适合射频功率、发射链路与功耗预算。</p></div>
        <div className="e-intro-meta"><p>P(dBm) = 10 · log10(P / 1 mW)</p><p className="e-mono">W ⇄ mW ⇄ dBW ⇄ dBm</p></div>
      </div>
      <div className="pw-grid">
        <section className="e-block pw-result" aria-labelledby="pw-convert-title">
          <div className="e-block-head"><span className="e-block-no">01</span><h2 id="pw-convert-title">功率单位换算</h2></div>
          <div className="e-block-body">
            <div className="pw-input-row">
              <NumberField id="pw-value" label="功率数值" value={text} onChange={setText} />
              <SelectField id="pw-unit" label="输入单位" value={unit}
                onChange={value => setUnit(value as PowerUnit)} options={UNIT_OPTIONS} />
            </div>
            <p className="e-boundary">输入数值与单位后立即换算；W / mW 必须大于 0，dBW / dBm 可为任意有限实数（包括 0 与负值）。仅功率单位换算，不含阻抗、电压或电流换算。</p>
            <div role="status" aria-live="polite" aria-atomic="true">
              {conversion && <p className="pw-summary">{conversion.summary}</p>}
              {!conversion && !inputError && <p className="e-block-note">输入功率数值并选择单位后立即显示换算结果。</p>}
            </div>
            {inputError && <p className="pw-error" role="alert">{inputError}</p>}
            {conversion && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="功率换算结果表格，可横向滚动">
              <table className="e-result-table pw-table">
                <caption>{conversion.summary}</caption>
                <thead><tr><th scope="col">单位</th><th scope="col">数值</th></tr></thead>
                <tbody>
                  {conversion.rows.map(row => <tr key={row.unit}>
                    <th scope="row">{row.label}（{row.symbol}）</th><td>{row.value}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>}
          </div>
        </section>
        <div className="pw-side">
          <section className="e-block" aria-labelledby="pw-reference-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="pw-reference-title">常用功率参考</h2></div>
            <div className="e-block-body">
              <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="常用功率参考表格，可横向滚动">
                <table className="e-result-table pw-reference">
                  <caption>常用 dBm 功率点对照</caption>
                  <thead><tr><th scope="col">dBm</th><th scope="col">dBW</th><th scope="col">mW</th><th scope="col">W</th></tr></thead>
                  <tbody>
                    {REFERENCE_ROWS.map(row => <tr key={row.dbm}>
                      <th scope="row">{row.dbm}</th><td>{row.dbw}</td><td>{row.mw}</td><td>{row.w}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
          <section className="e-block" aria-labelledby="pw-formula-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="pw-formula-title">公式与说明</h2></div>
            <div className="e-block-body">
              <p className="pw-equation e-mono">P(dBm) = 10 · log10(P / 1 mW)</p>
              <ul className="pw-formulas">
                <li><strong>dBm → W</strong>：P(W) = 10^((dBm − 30) / 10)</li>
                <li><strong>dBW → W</strong>：P(W) = 10^(dBW / 10)</li>
                <li><strong>dB 之间</strong>：dBm = dBW + 30</li>
                <li><strong>线性换算</strong>：1 W = 1000 mW</li>
              </ul>
              <p className="e-boundary">dBW 以 1 W 为参考，dBm 以 1 mW 为参考；结果为理想标量功率，未计阻抗、峰值/平均功率或测量不确定度。</p>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>仅功率单位换算，不含阻抗与电压换算</span><span>W / mW 必须 &gt; 0；dBW / dBm 可为负值</span></footer>
    </div>
  </main>;
}
