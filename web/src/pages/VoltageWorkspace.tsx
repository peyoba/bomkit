import { useState } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { parseNumberInput } from "../lib/measure";
import {
  VOLTAGE_REFERENCE_DBUV, VOLTAGE_UNITS, convertVoltage, formatVoltage, type VoltageUnit,
} from "../features/voltage/voltageConverter";
import "../features/voltage/voltage.css";

const UNIT_OPTIONS = VOLTAGE_UNITS.map(definition => ({
  value: definition.unit,
  label: `${definition.label}（${definition.symbol}）`,
}));

const REFERENCE_ROWS = VOLTAGE_REFERENCE_DBUV.map(dbuv => {
  const result = convertVoltage(dbuv, "dbuv");
  return {
    dbuv: formatVoltage(result.dbuv, "dbuv"),
    dbv: formatVoltage(result.dbv, "dbv"),
    mv: formatVoltage(result.mv, "mv"),
    v: formatVoltage(result.v, "v"),
  };
});

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function VoltageWorkspace({active = true}: {active?: boolean}) {
  const [unit, setUnit] = useState<VoltageUnit>("v");
  const [text, setText] = useState("1");

  let conversion: {summary: string; rows: {unit: VoltageUnit; label: string; symbol: string; value: string}[]} | null = null;
  let inputError = "";
  if (text.trim() !== "") {
    try {
      const value = parseNumberInput(text, "电压");
      const result = convertVoltage(value, unit);
      conversion = {
        summary: `${formatVoltage(result.v, "v")} = ${formatVoltage(result.mv, "mv")}`
          + ` = ${formatVoltage(result.uv, "uv")} = ${formatVoltage(result.dbv, "dbv")} = ${formatVoltage(result.dbuv, "dbuv")}`,
        rows: VOLTAGE_UNITS.map(definition => ({
          unit: definition.unit,
          label: definition.label,
          symbol: definition.symbol,
          value: formatVoltage(result[definition.unit], definition.unit),
        })),
      };
    } catch (cause) {
      inputError = cleanMessage(cause, "换算失败，请检查输入。");
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">VOLTAGE CONVERTER · 电压单位换算</p><h1>V、dBV 与 dBuV 转换计算器</h1>
          <p className="e-intro-copy">在伏特、毫伏、微伏、dBV 与 dBuV 之间实时换算，适合射频电平、音频与传感器信号预算。</p></div>
        <div className="e-intro-meta"><p>dBV = 20 · log10(V / 1 V)</p><p className="e-mono">dBuV = dBV + 120</p></div>
      </div>
      <div className="vd-grid">
        <section className="e-block vd-result" aria-labelledby="vd-convert-title">
          <div className="e-block-head"><span className="e-block-no">01</span><h2 id="vd-convert-title">电压单位换算</h2></div>
          <div className="e-block-body">
            <div className="vd-input-row">
              <NumberField id="vd-value" label="电压数值" value={text} onChange={setText} />
              <SelectField id="vd-unit" label="输入单位" value={unit}
                onChange={value => setUnit(value as VoltageUnit)} options={UNIT_OPTIONS} />
            </div>
            <p className="e-boundary">输入数值与单位后立即换算；V / mV / µV 必须大于 0，dBV / dBuV 可为任意有限实数（包括 0 与负值）。仅电压单位换算，不含功率、阻抗或电流换算。</p>
            <div role="status" aria-live="polite" aria-atomic="true">
              {conversion && <p className="vd-summary">{conversion.summary}</p>}
              {!conversion && !inputError && <p className="e-block-note">输入电压数值并选择单位后立即显示换算结果。</p>}
            </div>
            {inputError && <p className="vd-error" role="alert">{inputError}</p>}
            {conversion && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="电压换算结果表格，可横向滚动">
              <table className="e-result-table vd-table">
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
        <div className="vd-side">
          <section className="e-block" aria-labelledby="vd-reference-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="vd-reference-title">常用电压参考</h2></div>
            <div className="e-block-body">
              <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="常用电压参考表格，可横向滚动">
                <table className="e-result-table vd-reference">
                  <caption>常用 dBuV 电平对照</caption>
                  <thead><tr><th scope="col">dBuV</th><th scope="col">dBV</th><th scope="col">mV</th><th scope="col">V</th></tr></thead>
                  <tbody>
                    {REFERENCE_ROWS.map(row => <tr key={row.dbuv}>
                      <th scope="row">{row.dbuv}</th><td>{row.dbv}</td><td>{row.mv}</td><td>{row.v}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
          <section className="e-block" aria-labelledby="vd-formula-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="vd-formula-title">电压 dB 公式与说明</h2></div>
            <div className="e-block-body">
              <p className="vd-equation e-mono">dBV = 20 · log10(V / 1 V)</p>
              <ul className="vd-formulas">
                <li><strong>dBuV</strong>：dBuV = 20 · log10(V / 1 µV) = dBV + 120</li>
                <li><strong>dBV → V</strong>：V = 10^(dBV / 20)</li>
                <li><strong>dBuV → V</strong>：V = 10^((dBuV − 120) / 20)</li>
                <li><strong>线性换算</strong>：1 V = 1000 mV = 1000000 µV</li>
              </ul>
              <p className="e-boundary">dBV 以 1 V 为参考，dBuV 以 1 µV 为参考；按有效值电压计算，未计波形峰值/平均值、阻抗匹配或功率关系。</p>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>仅电压单位换算，不含功率与阻抗换算</span><span>V / mV / µV 必须 &gt; 0；dBV / dBuV 可为负值</span></footer>
    </div>
  </main>;
}
