import { useState } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { parseNumberInput } from "../lib/measure";
import {
  ANGLE_UNITS, INVERSE_FUNCTIONS, SPECIAL_ANGLES_DEG, formatAngleDegrees, formatAngleRadians,
  formatTrigValue, inverseTrig, trigValues, type AngleUnit, type InverseFunction,
} from "../features/trig/trigCalculator";
import "../features/trig/trig.css";

const CALC_TYPE_OPTIONS = [
  {value: "trig", label: "三角函数（角度 → 值）"},
  {value: "inverse", label: "反三角函数（值 → 角度）"},
];
const ANGLE_UNIT_OPTIONS = ANGLE_UNITS.map(unit => ({value: unit.value, label: unit.label}));
const INVERSE_OPTIONS = INVERSE_FUNCTIONS.map(fn => ({value: fn.value, label: fn.label}));
const REFERENCE_ROWS = SPECIAL_ANGLES_DEG.map(degrees => {
  const values = trigValues(degrees, "deg");
  return {
    degrees: formatAngleDegrees(degrees),
    sin: formatTrigValue(values.sin),
    cos: formatTrigValue(values.cos),
    tan: formatTrigValue(values.tan),
  };
});

type CalcType = "trig" | "inverse";

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function TrigWorkspace({active = true}: {active?: boolean}) {
  const [calcType, setCalcType] = useState<CalcType>("trig");
  const [angle, setAngle] = useState("30");
  const [angleUnit, setAngleUnit] = useState<AngleUnit>("deg");
  const [inverseFn, setInverseFn] = useState<InverseFunction>("asin");
  const [inverseValue, setInverseValue] = useState("0.5");

  let conversion: {summary: string; rows: {label: string; value: string}[]} | null = null;
  let inputError = "";
  if (calcType === "trig" && angle.trim() !== "") {
    try {
      const values = trigValues(parseNumberInput(angle, "角度"), angleUnit);
      conversion = {
        summary: `${formatAngleDegrees(values.degrees)} = ${formatAngleRadians(values.radians)}`
          + ` · sin ${formatTrigValue(values.sin)} · cos ${formatTrigValue(values.cos)} · tan ${formatTrigValue(values.tan)}`,
        rows: [
          {label: "角度（度）", value: formatAngleDegrees(values.degrees)},
          {label: "角度（弧度）", value: formatAngleRadians(values.radians)},
          {label: "sin θ", value: formatTrigValue(values.sin)},
          {label: "cos θ", value: formatTrigValue(values.cos)},
          {label: "tan θ", value: formatTrigValue(values.tan)},
        ],
      };
    } catch (cause) {
      inputError = cleanMessage(cause, "计算失败，请检查输入。");
    }
  } else if (calcType === "inverse" && inverseValue.trim() !== "") {
    try {
      const value = parseNumberInput(inverseValue, "输入值");
      const result = inverseTrig(inverseFn, value);
      conversion = {
        summary: `${inverseFn}(${formatTrigValue(value)}) = ${formatAngleDegrees(result.degrees)} = ${formatAngleRadians(result.radians)}`,
        rows: [
          {label: "函数", value: inverseFn},
          {label: "输入值", value: formatTrigValue(value)},
          {label: "角度（度）", value: formatAngleDegrees(result.degrees)},
          {label: "角度（弧度）", value: formatAngleRadians(result.radians)},
        ],
      };
    } catch (cause) {
      inputError = cleanMessage(cause, "计算失败，请检查输入。");
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">TRIGONOMETRY · 三角函数与反三角函数</p><h1>三角函数计算器</h1>
          <p className="e-intro-copy">在度与弧度之间计算 sin、cos、tan，或由 asin、acos、atan 反算角度，并附常用特殊角速查。</p></div>
        <div className="e-intro-meta"><p>sin θ · cos θ · tan θ</p><p className="e-mono">asin · acos · atan ⇄ 度 / 弧度</p></div>
      </div>
      <div className="tg-grid">
        <div className="tg-main">
          <section className="e-block" aria-labelledby="tg-param-title">
            <div className="e-block-head"><span className="e-block-no">01</span><h2 id="tg-param-title">三角函数计算</h2></div>
            <div className="e-block-body">
              <div className="e-field-grid cols-2">
                <SelectField id="tg-type" label="计算类型" value={calcType} options={CALC_TYPE_OPTIONS}
                  onChange={value => setCalcType(value as CalcType)} />
              </div>
              {calcType === "trig" ? <div className="e-field-grid cols-2">
                <div className="tg-pair">
                  <NumberField id="tg-angle" label="角度" value={angle} onChange={setAngle} />
                  <SelectField id="tg-angle-unit" label="角度单位" value={angleUnit} options={ANGLE_UNIT_OPTIONS}
                    onChange={value => setAngleUnit(value as AngleUnit)} />
                </div>
              </div> : <div className="e-field-grid cols-2">
                <SelectField id="tg-inverse-fn" label="反三角函数" value={inverseFn} options={INVERSE_OPTIONS}
                  onChange={value => setInverseFn(value as InverseFunction)} />
                <NumberField id="tg-inverse-value" label="输入值" value={inverseValue} onChange={setInverseValue} />
              </div>}
              <p className="e-boundary">三角函数输入角度后立即计算 sin、cos、tan；反三角函数输入值后立即输出度与弧度。asin / acos 输入值必须在 [-1, 1] 范围内；tan 在 90°、270° 等 cos ≈ 0 处显示“无定义”。角度允许负值与超过 360° 的任意有限实数。</p>
              <div role="status" aria-live="polite" aria-atomic="true">
                {conversion && <p className="tg-summary">{conversion.summary}</p>}
                {!conversion && !inputError && <p className="e-block-note">输入角度或数值后立即显示计算结果。</p>}
              </div>
              {inputError && <p className="tg-error" role="alert">{inputError}</p>}
            </div>
          </section>
          <section className="e-block tg-result" aria-labelledby="tg-result-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="tg-result-title">三角函数结果</h2></div>
            <div className="e-block-body">
              {conversion && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="三角函数结果表格，可横向滚动">
                <table className="e-result-table tg-table">
                  <caption>{conversion.summary}</caption>
                  <thead><tr><th scope="col">项目</th><th scope="col">数值</th></tr></thead>
                  <tbody>{conversion.rows.map(row => <tr key={row.label}>
                    <th scope="row">{row.label}</th><td>{row.value}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
              {!conversion && !inputError && <p className="e-block-note">填写有效输入后，这里会列出角度与函数值。</p>}
            </div>
          </section>
        </div>
        <div className="tg-side">
          <section className="e-block" aria-labelledby="tg-reference-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="tg-reference-title">常用特殊角</h2></div>
            <div className="e-block-body">
              <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="常用特殊角表格，可横向滚动">
                <table className="e-result-table tg-reference">
                  <caption>常用角度的 sin、cos、tan 值</caption>
                  <thead><tr><th scope="col">角度</th><th scope="col">sin</th><th scope="col">cos</th><th scope="col">tan</th></tr></thead>
                  <tbody>{REFERENCE_ROWS.map(row => <tr key={row.degrees}>
                    <th scope="row">{row.degrees}</th><td>{row.sin}</td><td>{row.cos}</td><td>{row.tan}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </div>
          </section>
          <section className="e-block" aria-labelledby="tg-formula-title">
            <div className="e-block-head"><span className="e-block-no">04</span><h2 id="tg-formula-title">三角函数公式与说明</h2></div>
            <div className="e-block-body">
              <p className="tg-equation e-mono">tan θ = sin θ / cos θ</p>
              <ul className="tg-formulas">
                <li><strong>角度换算</strong>：弧度 = 度 × π / 180；度 = 弧度 × 180 / π</li>
                <li><strong>特殊角</strong>：30°、45°、60° 的 sin/cos/tan 为常用精确值</li>
                <li><strong>无定义</strong>：cos θ = 0 时 tan θ 无定义（90°、270° 等）</li>
                <li><strong>反三角</strong>：asin / acos 定义域 [-1, 1]；atan 定义域为全体实数</li>
              </ul>
              <p className="e-boundary">结果按双精度浮点计算并保留 8 位有效数字；接近 0、±1 的浮点尾差已归一化。仅数学计算，不含单位换算或三角形边长求解。</p>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>数学三角函数 · 度 / 弧度 · 结果保留 8 位有效数字</span><span>tan 在 cos θ = 0 处显示“无定义”</span></footer>
    </div>
  </main>;
}
