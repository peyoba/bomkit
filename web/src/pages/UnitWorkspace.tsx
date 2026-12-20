import { useState } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { parseIntegerInput, parseNumberInput } from "../lib/measure";
import {
  COMMON_MIL_WIDTHS, LENGTH_UNITS, convertLength, formatFractionInch, formatLength,
  fractionToInch, toFractionInch, unitDefinition, type LengthUnit,
} from "../features/unit/unitConverter";
import "../features/unit/unit.css";

const UNIT_OPTIONS = LENGTH_UNITS.map(unit => ({value: unit.unit, label: `${unit.label}（${unit.symbol}）`}));

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function UnitWorkspace({active = true}: {active?: boolean}) {
  const [leftUnit, setLeftUnit] = useState<LengthUnit>("inch");
  const [rightUnit, setRightUnit] = useState<LengthUnit>("mm");
  const [leftText, setLeftText] = useState("1");
  const [rightText, setRightText] = useState("25.4");
  // 规范值（米）；两侧任一有效输入都更新它，再同步到另一侧、结果表和分数英寸。
  const [meters, setMeters] = useState<number | null>(convertLength(1, "inch", "m"));
  const [inputError, setInputError] = useState("");
  const [numerator, setNumerator] = useState("3");
  const [denominator, setDenominator] = useState("8");

  /** 以左侧为输入源：左文本 → 米 → 右侧文本与结果表。 */
  function applyLeft(text: string, from: LengthUnit, to: LengthUnit) {
    setLeftText(text);
    if (text.trim() === "") {
      setRightText("");
      setMeters(null);
      setInputError("");
      return;
    }
    try {
      const nextMeters = convertLength(parseNumberInput(text, "数值"), from, "m");
      setMeters(nextMeters);
      setRightText(formatLength(convertLength(nextMeters, "m", to)));
      setInputError("");
    } catch (cause) {
      setMeters(null);
      setInputError(cleanMessage(cause, "换算失败，请检查输入。"));
    }
  }

  /** 以右侧为输入源：右文本 → 米 → 左侧文本与结果表。 */
  function applyRight(text: string, from: LengthUnit, to: LengthUnit) {
    setRightText(text);
    if (text.trim() === "") {
      setLeftText("");
      setMeters(null);
      setInputError("");
      return;
    }
    try {
      const nextMeters = convertLength(parseNumberInput(text, "数值"), from, "m");
      setMeters(nextMeters);
      setLeftText(formatLength(convertLength(nextMeters, "m", to)));
      setInputError("");
    } catch (cause) {
      setMeters(null);
      setInputError(cleanMessage(cause, "换算失败，请检查输入。"));
    }
  }

  function changeLeftUnit(next: LengthUnit) {
    setLeftUnit(next);
    applyLeft(leftText, next, rightUnit);
  }

  function changeRightUnit(next: LengthUnit) {
    setRightUnit(next);
    applyRight(rightText, next, leftUnit);
  }

  function swapDirection() {
    setLeftUnit(rightUnit);
    setRightUnit(leftUnit);
    setInputError("");
    applyLeft(rightText, rightUnit, leftUnit);
  }

  let conversion: {
    summary: string;
    rows: {unit: string; label: string; symbol: string; value: string}[];
    fraction: string;
  } | null = null;
  if (meters !== null) {
    const rows = LENGTH_UNITS.map(definition => ({
      unit: definition.unit,
      label: definition.label,
      symbol: definition.symbol,
      value: formatLength(convertLength(meters, "m", definition.unit)),
    }));
    const inches = convertLength(meters, "m", "inch");
    conversion = {
      summary: `${formatLength(convertLength(meters, "m", leftUnit))} ${unitDefinition(leftUnit).symbol}`
        + ` = ${formatLength(convertLength(meters, "m", rightUnit))} ${unitDefinition(rightUnit).symbol}`,
      rows,
      fraction: formatFractionInch(toFractionInch(inches)),
    };
  }

  let fractionResult: {summary: string} | null = null;
  let fractionError = "";
  if (numerator.trim() !== "" && denominator.trim() !== "") {
    try {
      const n = parseIntegerInput(numerator, "分子");
      const d = parseIntegerInput(denominator, "分母");
      const inches = fractionToInch(n, d);
      fractionResult = {
        summary: `${n}/${d} in = ${formatLength(inches)} in = ${formatLength(convertLength(inches, "inch", "mm"))} mm`
          + ` = ${formatLength(convertLength(inches, "inch", "mil"))} mil`,
      };
    } catch (cause) {
      fractionError = cleanMessage(cause, "分数换算失败，请检查输入。");
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">UNIT CONVERTER · 长度单位换算</p><h1>英制与公制尺寸转换器</h1>
          <p className="e-intro-copy">两侧均可输入，公制与英制双向实时换算；同时提供分数英寸换算与常用 PCB 线宽速查。</p></div>
        <div className="e-intro-meta"><p>1 in = 25.4 mm 精确值</p><p className="e-mono">mm ⇄ µm ⇄ mil ⇄ inch</p></div>
      </div>
      <div className="uc-grid">
        <section className="e-block" aria-labelledby="uc-convert-title">
          <div className="e-block-head"><span className="e-block-no">01</span><h2 id="uc-convert-title">长度双向换算</h2></div>
          <div className="e-block-body">
            <div className="uc-pair">
              <div className="uc-pair-side">
                <NumberField id="uc-value" label="输入数值" value={leftText}
                  onChange={text => applyLeft(text, leftUnit, rightUnit)} />
                <SelectField id="uc-unit" label="输入单位" value={leftUnit}
                  onChange={value => changeLeftUnit(value as LengthUnit)} options={UNIT_OPTIONS} />
              </div>
              <button type="button" className="e-btn uc-swap" aria-label="互换两侧输入" onClick={swapDirection}>⇄ 互换</button>
              <div className="uc-pair-side">
                <NumberField id="uc-target-value" label="反向输入数值" value={rightText}
                  onChange={text => applyRight(text, rightUnit, leftUnit)} />
                <SelectField id="uc-target-unit" label="反向输入单位" value={rightUnit}
                  onChange={value => changeRightUnit(value as LengthUnit)} options={UNIT_OPTIONS} />
              </div>
            </div>
            <p className="e-boundary">两侧均可输入：修改任一侧数值或单位后，另一侧与下表同步；也可点“互换”交换方向。1 in = 25.4 mm、1 mil = 0.0254 mm 为精确定义值，数值允许正负与 0。</p>
            <div role="status" aria-live="polite" aria-atomic="true">
              {conversion && <p className="uc-summary">{conversion.summary}</p>}
              {!conversion && !inputError && <p className="e-block-note">在任意一侧输入数值与单位后立即显示换算结果。</p>}
            </div>
            {inputError && <p className="uc-error" role="alert">{inputError}</p>}
            {conversion && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="长度换算结果表格，可横向滚动">
              <table className="e-result-table">
                <caption>{conversion.summary}；分数英寸取最近 1/64</caption>
                <thead><tr><th scope="col">单位</th><th scope="col">数值</th></tr></thead>
                <tbody>
                  {conversion.rows.map(row => <tr key={row.unit}>
                    <th scope="row">{row.label}（{row.symbol}）</th><td>{row.value} {row.symbol}</td>
                  </tr>)}
                  <tr><th scope="row">分数英寸（最近 1/64）</th><td>{conversion.fraction}</td></tr>
                </tbody>
              </table>
            </div>}
          </div>
        </section>
        <div className="uc-side">
          <section className="e-block" aria-labelledby="uc-fraction-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="uc-fraction-title">分数英寸换算</h2></div>
            <div className="e-block-body">
              <div className="e-field-grid">
                <NumberField id="uc-numerator" label="分子" value={numerator} onChange={setNumerator} />
                <NumberField id="uc-denominator" label="分母" value={denominator} onChange={setDenominator} />
              </div>
              <p className="e-boundary">例如 3/8、19/64 或 -1/2；分母必须是大于 0 的整数。</p>
              <div role="status" aria-live="polite" aria-atomic="true">
                {fractionResult && <p className="uc-fraction-summary">{fractionResult.summary}</p>}
                {!fractionResult && !fractionError && <p className="e-block-note">输入整数分子与分母后显示十进制英寸、毫米和密耳。</p>}
              </div>
              {fractionError && <p className="uc-error" role="alert">{fractionError}</p>}
            </div>
          </section>
          <section className="e-block" aria-labelledby="uc-reference-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="uc-reference-title">常用 PCB 线宽速查</h2></div>
            <div className="e-block-body">
              <table className="e-result-table uc-reference">
                <caption>密耳（mil）与毫米（mm）对照</caption>
                <thead><tr><th scope="col">mil</th><th scope="col">mm</th></tr></thead>
                <tbody>
                  {COMMON_MIL_WIDTHS.map(mil => <tr key={mil}>
                    <th scope="row">{mil} mil</th><td>{formatLength(convertLength(mil, "mil", "mm"))} mm</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>仅长度换算，不含铜厚 oz / AWG / 面积换算</span><span>换算系数为精确定义值，展示按有效数字裁剪</span></footer>
    </div>
  </main>;
}
