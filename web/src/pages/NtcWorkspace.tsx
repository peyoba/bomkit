import { useState, type FormEvent } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { formatSignificant, parseNonNegativeNumber, parseNumberInput, parsePositiveNumber } from "../lib/measure";
import {
  buildNtcTable, checkNtc, type NtcModel, type NtcTableRow,
} from "../features/ntc/ntc";
import "../features/ntc/ntc.css";

const MODEL_OPTIONS = [
  {value: "beta", label: "B 值方程（R25 + B）"},
  {value: "steinhart", label: "Steinhart–Hart 三系数"},
];

interface BetaFields { r25: string; bValue: string; r25TolerancePct: string; bTolerancePct: string }
interface SteinhartFields { a: string; b: string; c: string; resistanceTolerancePct: string }
interface RangeFields { startC: string; endC: string; stepC: string }

const DEFAULT_BETA: BetaFields = {r25: "10000", bValue: "3950", r25TolerancePct: "1", bTolerancePct: "1"};
const DEFAULT_STEINHART: SteinhartFields = {
  a: "1.1293777e-3", b: "2.341e-4", c: "8.767e-8", resistanceTolerancePct: "1",
};

function formatOhms(value: number): string {
  if (Math.abs(value) >= 1000) return `${formatSignificant(value / 1000, 5)} kΩ`;
  return `${formatSignificant(value, 5)} Ω`;
}

function formatTemperature(value: number): string {
  return formatSignificant(value, 5);
}

function formatSigned(value: number, digits = 4): string {
  if (Math.abs(value) < 1e-12) return "0";
  const text = formatSignificant(Math.abs(value), digits);
  return value > 0 ? `+${text}` : `-${text}`;
}

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function NtcWorkspace({active = true}: {active?: boolean}) {
  const [model, setModel] = useState<"beta" | "steinhart">("beta");
  const [betaFields, setBetaFields] = useState<BetaFields>(DEFAULT_BETA);
  const [steinhartFields, setSteinhartFields] = useState<SteinhartFields>(DEFAULT_STEINHART);
  const [range, setRange] = useState<RangeFields>({startC: "-40", endC: "125", stepC: "1"});
  const [table, setTable] = useState<{rows: NtcTableRow[]; summary: string} | null>(null);
  const [tableError, setTableError] = useState("");
  const [measuredResistance, setMeasuredResistance] = useState("");
  const [measuredTemperature, setMeasuredTemperature] = useState("");
  const [checkResult, setCheckResult] = useState<{headline: string; lines: string[]} | null>(null);
  const [checkError, setCheckError] = useState("");

  function buildModel(): NtcModel {
    if (model === "beta") {
      return {
        model: "beta",
        r25: parsePositiveNumber(betaFields.r25, "R25"),
        bValue: parsePositiveNumber(betaFields.bValue, "B 值"),
        r25TolerancePct: parseNonNegativeNumber(betaFields.r25TolerancePct, "R25 容差"),
        bTolerancePct: parseNonNegativeNumber(betaFields.bTolerancePct, "B 容差"),
      };
    }
    return {
      model: "steinhart",
      a: parseNumberInput(steinhartFields.a, "Steinhart–Hart A"),
      b: parseNumberInput(steinhartFields.b, "Steinhart–Hart B"),
      c: parseNumberInput(steinhartFields.c, "Steinhart–Hart C"),
      resistanceTolerancePct: parseNonNegativeNumber(steinhartFields.resistanceTolerancePct, "阻值容差"),
    };
  }

  function runTable(event: FormEvent) {
    event.preventDefault();
    try {
      const configured = buildModel();
      const startC = parseNumberInput(range.startC, "起始温度");
      const endC = parseNumberInput(range.endC, "结束温度");
      const stepC = parsePositiveNumber(range.stepC, "温度步进");
      const rows = buildNtcTable(configured, {startC, endC, stepC});
      const parameterSummary = configured.model === "beta"
        ? `B 值模型 · R25 ${formatOhms(configured.r25)} · B ${formatSignificant(configured.bValue, 6)} K`
          + ` · R25 容差 ${formatSignificant(configured.r25TolerancePct, 4)}% · B 容差 ${formatSignificant(configured.bTolerancePct, 4)}%`
        : `Steinhart–Hart · A ${formatSignificant(configured.a, 6)} / K · B ${formatSignificant(configured.b, 6)} / K`
          + ` · C ${formatSignificant(configured.c, 6)} / K³ · 阻值容差 ${formatSignificant(configured.resistanceTolerancePct, 4)}%`;
      setTable({
        rows,
        summary: `${parameterSummary} · ${formatTemperature(startC)} °C ～ ${formatTemperature(endC)} °C`
          + ` · 步进 ${formatTemperature(stepC)} °C · 共 ${rows.length} 行`,
      });
      setTableError("");
    } catch (cause) {
      setTableError(cleanMessage(cause, "生成核查表失败，请检查参数。"));
      setTable(null);
    }
  }

  function runCheck(event: FormEvent) {
    event.preventDefault();
    try {
      const configured = buildModel();
      const resistance = parsePositiveNumber(measuredResistance, "实测电阻");
      const hasMeasuredTemperature = measuredTemperature.trim() !== "";
      const temperature = hasMeasuredTemperature ? parseNumberInput(measuredTemperature, "实测温度") : null;
      const result = checkNtc(configured, resistance, temperature);
      const derived = formatTemperature(result.derivedTemperatureC);
      if (result.verdict === null) {
        setCheckResult({
          headline: `反算温度 ${derived} °C`,
          lines: [
            `实测电阻 ${formatOhms(result.measuredResistance)} 对应约 ${derived} °C。`,
            "补充实测温度后，可按容差带判定实测电阻是否偏高或偏低。",
          ],
        });
      } else {
        const measuredT = result.measuredTemperatureC ?? 0;
        const nominal = result.nominal ?? 0;
        const min = result.min ?? 0;
        const max = result.max ?? 0;
        const deviation = result.deviationPct ?? 0;
        const deltaT = result.temperatureDeltaC ?? 0;
        const headline = result.verdict === "in-range"
          ? "判定：实测电阻在允许范围内"
          : result.verdict === "above"
            ? "判定：实测电阻高于允许上限"
            : "判定：实测电阻低于允许下限";
        setCheckResult({
          headline,
          lines: [
            `实测 ${formatTemperature(measuredT)} °C 时标称 ${formatOhms(nominal)}，允许范围 ${formatOhms(min)} ～ ${formatOhms(max)}。`,
            `实测电阻 ${formatOhms(result.measuredResistance)}，相对标称偏差 ${formatSigned(deviation)}%。`,
            `由实测电阻反算温度 ${derived} °C，与实测温度相差 ${formatSigned(deltaT)} °C。`,
          ],
        });
      }
      setCheckError("");
    } catch (cause) {
      setCheckError(cleanMessage(cause, "核查失败，请检查输入。"));
      setCheckResult(null);
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">NTC THERMISTOR · 温度核查</p><h1>NTC 电阻值与温度核查表</h1>
          <p className="e-intro-copy">按 R25 与 B 值（或 Steinhart–Hart 三系数）生成 1 °C 步进的阻值核查表，支持由实测电阻反算温度并判定是否落在容差内。</p></div>
        <div className="e-intro-meta"><p>B 值方程 / Steinhart–Hart</p><p className="e-mono">R25 · B25/50 · R(T)</p></div>
      </div>
      <div className="ntc-grid">
        <section className="e-block" aria-labelledby="ntc-param-title">
          <div className="e-block-head"><span className="e-block-no">01</span><h2 id="ntc-param-title">器件参数与温度范围</h2></div>
          <form className="e-block-body" onSubmit={runTable}>
            <div className="e-field-grid cols-2">
              <SelectField id="ntc-model" label="计算模型" value={model} options={MODEL_OPTIONS}
                onChange={value => setModel(value as "beta" | "steinhart")} />
              {model === "beta"
                ? <>
                  <NumberField id="ntc-r25" label="R25 标称阻值" unit="Ω" value={betaFields.r25}
                    onChange={value => setBetaFields(previous => ({...previous, r25: value}))} />
                  <NumberField id="ntc-b" label="B 值" unit="K" value={betaFields.bValue}
                    onChange={value => setBetaFields(previous => ({...previous, bValue: value}))} />
                  <NumberField id="ntc-r25-tol" label="R25 容差" unit="%" value={betaFields.r25TolerancePct}
                    onChange={value => setBetaFields(previous => ({...previous, r25TolerancePct: value}))} />
                  <NumberField id="ntc-b-tol" label="B 值容差" unit="%" value={betaFields.bTolerancePct}
                    onChange={value => setBetaFields(previous => ({...previous, bTolerancePct: value}))} />
                </>
                : <>
                  <NumberField id="ntc-sh-a" label="Steinhart–Hart A" unit="1/K" value={steinhartFields.a}
                    onChange={value => setSteinhartFields(previous => ({...previous, a: value}))} />
                  <NumberField id="ntc-sh-b" label="Steinhart–Hart B" unit="1/K" value={steinhartFields.b}
                    onChange={value => setSteinhartFields(previous => ({...previous, b: value}))} />
                  <NumberField id="ntc-sh-c" label="Steinhart–Hart C" unit="1/K³" value={steinhartFields.c}
                    onChange={value => setSteinhartFields(previous => ({...previous, c: value}))} />
                  <NumberField id="ntc-sh-tol" label="阻值容差" unit="%" value={steinhartFields.resistanceTolerancePct}
                    onChange={value => setSteinhartFields(previous => ({...previous, resistanceTolerancePct: value}))} />
                </>}
            </div>
            <div className="e-field-grid cols-3">
              <NumberField id="ntc-start" label="起始温度" unit="°C" value={range.startC}
                onChange={value => setRange(previous => ({...previous, startC: value}))} />
              <NumberField id="ntc-end" label="结束温度" unit="°C" value={range.endC}
                onChange={value => setRange(previous => ({...previous, endC: value}))} />
              <NumberField id="ntc-step" label="温度步进" unit="°C" value={range.stepC}
                onChange={value => setRange(previous => ({...previous, stepC: value}))} />
            </div>
            <div className="ntc-actions">
              <button type="submit" className="e-btn e-btn-primary">生成核查表</button>
            </div>
            <p className="e-boundary">{model === "beta"
              ? "B 值需与数据手册参考点一致（如 B25/50 或 B25/85）；单 B 模型在温度两端有误差，容差带取 R25 与 B 值容差四角点的最坏情况包络。"
              : "Steinhart–Hart 系数以数据手册为准；容差带按阻值倍率 ±阻值容差% 简化估算。当前示例系数仅供演示，对应约 10 kΩ / B3950 曲线。"}</p>
          </form>
        </section>
        <section className="e-block" aria-labelledby="ntc-check-title">
          <div className="e-block-head"><span className="e-block-no">02</span><h2 id="ntc-check-title">实测电阻核查</h2></div>
          <form className="e-block-body" onSubmit={runCheck}>
            <div className="e-field-grid cols-2">
              <NumberField id="ntc-measured-resistance" label="实测电阻" unit="Ω" value={measuredResistance}
                onChange={setMeasuredResistance} placeholder="例如 10000" />
              <NumberField id="ntc-measured-temperature" label="实测温度（可选）" unit="°C" value={measuredTemperature}
                onChange={setMeasuredTemperature} placeholder="例如 25" />
            </div>
            <div className="ntc-actions">
              <button type="submit" className="e-btn e-btn-primary">核查实测电阻</button>
            </div>
            <p className="e-boundary">只填电阻可反算温度；同时填实测温度可判断是否落在容差带内。测量时请控制激励电流，避免 I²R 自热使读数偏低。</p>
            {checkError && <p className="ntc-error" role="alert">{checkError}</p>}
            <div role="status" aria-live="polite" aria-atomic="true">
              {!checkResult && !checkError && <p className="e-block-note">填写实测电阻后点击“核查实测电阻”。</p>}
              {checkResult && <div className="ntc-check-result">
                <p className="ntc-result-name">{checkResult.headline}</p>
                {checkResult.lines.map(line => <p key={line} className="e-block-note">{line}</p>)}
              </div>}
            </div>
          </form>
        </section>
      </div>
      <section className="e-block ntc-result" aria-labelledby="ntc-result-title">
        <div className="e-block-head"><span className="e-block-no">03</span><h2 id="ntc-result-title">核查表</h2><span className="e-spacer" />
          <button type="button" className="e-btn" onClick={() => {setTable(null); setTableError("");}}>清空结果</button></div>
        <div className="e-block-body">
          {tableError && <p className="ntc-error" role="alert">{tableError}</p>}
          <div role="status" aria-live="polite" aria-atomic="true">
            {!table && !tableError && <p className="e-block-note">设置器件参数与温度范围后点击“生成核查表”。</p>}
            {table && <p className="ntc-summary">{table.summary}</p>}
          </div>
          {table && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="NTC 核查表，可滚动">
            <table className="e-result-table">
              <caption>NTC 阻值核查表；容差带为最坏情况估算，不是统计分布</caption>
              <thead><tr><th scope="col">温度 / °C</th><th scope="col">标称阻值</th><th scope="col">允许下限</th><th scope="col">允许上限</th></tr></thead>
              <tbody>{table.rows.map(row => <tr key={row.temperatureC}>
                <td>{formatTemperature(row.temperatureC)}</td>
                <td>{formatOhms(row.nominal)}</td>
                <td>{formatOhms(row.min)}</td>
                <td>{formatOhms(row.max)}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        </div>
      </section>
      <footer className="e-page-foot"><span>B 值方程与 Steinhart–Hart 为通用公式估算 · 不替代数据手册曲线与实测校准</span><span>测量时控制激励电流，避免 I²R 自热</span></footer>
    </div>
  </main>;
}
