import { useState } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { parsePositiveNumber } from "../lib/measure";
import {
  FREQUENCY_UNITS, MATERIALS, REFERENCE_FREQUENCIES_HZ, conductivitySiemensPerMeter,
  formatConductivity, formatFrequency, formatPermeability, formatResistivity, formatSkinDepth,
  frequencyToHertz, resolveResistivity, skinDepthMeters,
  type FrequencyUnit, type Material,
} from "../features/skin/skinDepth";
import "../features/skin/skin.css";

const FREQUENCY_OPTIONS = FREQUENCY_UNITS.map(unit => ({
  value: unit.unit,
  label: `${unit.label}（${unit.symbol}）`,
}));
const MATERIAL_OPTIONS = MATERIALS.map(material => ({value: material.material, label: material.label}));
const MATERIAL_NAMES: Record<Material, string> = {
  copper: "铜", aluminum: "铝", gold: "金", silver: "银", custom: "自定义",
};
const REFERENCE_ROWS = REFERENCE_FREQUENCIES_HZ.map(hz => ({
  frequency: formatFrequency(hz),
  depth: formatSkinDepth(skinDepthMeters(hz, resolveResistivity("copper"))),
}));

interface ValueWithUnit<U extends string> { value: string; unit: U }

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function SkinDepthWorkspace({active = true}: {active?: boolean}) {
  const [frequency, setFrequency] = useState<ValueWithUnit<FrequencyUnit>>({value: "1", unit: "mhz"});
  const [material, setMaterial] = useState<Material>("copper");
  const [relativePermeability, setRelativePermeability] = useState("1");
  const [customResistivity, setCustomResistivity] = useState("5e-8");

  let conversion: {summary: string; rows: {label: string; value: string}[]} | null = null;
  let inputError = "";
  if (frequency.value.trim() !== "") {
    try {
      const hz = frequencyToHertz(parsePositiveNumber(frequency.value, "频率"), frequency.unit);
      const resistivity = resolveResistivity(
        material,
        material === "custom" ? parsePositiveNumber(customResistivity, "自定义电阻率") : undefined,
      );
      const permeability = parsePositiveNumber(relativePermeability, "相对磁导率");
      const depth = skinDepthMeters(hz, resistivity, permeability);
      conversion = {
        summary: `${formatFrequency(hz)} · ${MATERIAL_NAMES[material]} · δ = ${formatSkinDepth(depth)} · μr ${formatPermeability(permeability)}`,
        rows: [
          {label: "趋肤深度 δ", value: formatSkinDepth(depth)},
          {label: "频率 f", value: formatFrequency(hz)},
          {label: "电阻率 ρ", value: formatResistivity(resistivity)},
          {label: "电导率 σ", value: formatConductivity(conductivitySiemensPerMeter(resistivity))},
          {label: "相对磁导率 μr", value: formatPermeability(permeability)},
        ],
      };
    } catch (cause) {
      inputError = cleanMessage(cause, "计算失败，请检查输入。");
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">SKIN DEPTH · 趋肤效应估算</p><h1>趋肤深度计算器</h1>
          <p className="e-intro-copy">按频率、材料电阻率与相对磁导率计算趋肤深度 δ，适用于 PCB 铜箔、线缆与射频导体损耗估算。</p></div>
        <div className="e-intro-meta"><p>δ = √(ρ / (π · f · μ0 · μr))</p><p className="e-mono">μ0 = 4π × 10⁻⁷ H/m</p></div>
      </div>
      <div className="sk-grid">
        <div className="sk-main">
          <section className="e-block" aria-labelledby="sk-param-title">
            <div className="e-block-head"><span className="e-block-no">01</span><h2 id="sk-param-title">趋肤深度计算</h2></div>
            <div className="e-block-body">
              <div className="e-field-grid cols-2">
                <div className="sk-pair">
                  <NumberField id="sk-frequency" label="频率 f" value={frequency.value}
                    onChange={value => setFrequency(previous => ({...previous, value}))} />
                  <SelectField id="sk-frequency-unit" label="频率单位" value={frequency.unit} options={FREQUENCY_OPTIONS}
                    onChange={value => setFrequency(previous => ({...previous, unit: value as FrequencyUnit}))} />
                </div>
                <SelectField id="sk-material" label="材料" value={material} options={MATERIAL_OPTIONS}
                  onChange={value => setMaterial(value as Material)} />
              </div>
              <div className="e-field-grid cols-2">
                <div className="sk-single">
                  <NumberField id="sk-mur" label="相对磁导率 μr" value={relativePermeability} onChange={setRelativePermeability} />
                </div>
                {material === "custom" && <div className="sk-single">
                  <NumberField id="sk-resistivity" label="自定义电阻率 ρ（Ω·m）" value={customResistivity} onChange={setCustomResistivity} />
                </div>}
              </div>
              <p className="e-boundary">输入频率后立即计算；频率、电阻率与相对磁导率必须大于 0，自定义电阻率支持科学计数法（如 5e-8）。铜 20 °C 取 ρ = 1.724e-8 Ω·m；理想均匀导体模型，未计表面粗糙度、温度漂移、磁导率非线性与镀层。</p>
              <div role="status" aria-live="polite" aria-atomic="true">
                {conversion && <p className="sk-summary">{conversion.summary}</p>}
                {!conversion && !inputError && <p className="e-block-note">输入频率后立即显示趋肤深度。</p>}
              </div>
              {inputError && <p className="sk-error" role="alert">{inputError}</p>}
            </div>
          </section>
          <section className="e-block sk-result" aria-labelledby="sk-result-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="sk-result-title">趋肤深度结果</h2></div>
            <div className="e-block-body">
              {conversion && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="趋肤深度结果表格，可横向滚动">
                <table className="e-result-table sk-table">
                  <caption>{conversion.summary}</caption>
                  <thead><tr><th scope="col">指标</th><th scope="col">数值</th></tr></thead>
                  <tbody>{conversion.rows.map(row => <tr key={row.label}>
                    <th scope="row">{row.label}</th><td>{row.value}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
              {!conversion && !inputError && <p className="e-block-note">填写有效参数后，这里会列出趋肤深度、电阻率与电导率。</p>}
            </div>
          </section>
        </div>
        <div className="sk-side">
          <section className="e-block" aria-labelledby="sk-reference-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="sk-reference-title">铜材趋肤深度速查</h2></div>
            <div className="e-block-body">
              <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="铜材趋肤深度速查表格，可横向滚动">
                <table className="e-result-table sk-reference">
                  <caption>铜（ρ = 1.724e-8 Ω·m，μr = 1）常用频率</caption>
                  <thead><tr><th scope="col">频率</th><th scope="col">趋肤深度 δ</th></tr></thead>
                  <tbody>{REFERENCE_ROWS.map(row => <tr key={row.frequency}>
                    <th scope="row">{row.frequency}</th><td>{row.depth}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </div>
          </section>
          <section className="e-block" aria-labelledby="sk-formula-title">
            <div className="e-block-head"><span className="e-block-no">04</span><h2 id="sk-formula-title">趋肤深度公式与说明</h2></div>
            <div className="e-block-body">
              <p className="sk-equation e-mono">δ = √(ρ / (π · f · μ0 · μr))</p>
              <ul className="sk-formulas">
                <li><strong>趋肤深度 δ</strong>：电流密度下降到表面 1/e（约 36.8%）处的深度</li>
                <li><strong>电导率</strong>：σ = 1 / ρ；铜约 58.0 MS/m</li>
                <li><strong>频率关系</strong>：δ 与 √f 成反比；频率升高 4 倍，δ 减半</li>
                <li><strong>磁导率</strong>：μr &gt; 1 时 δ 按 1/√μr 减小；铁磁材料需用实际 μr</li>
              </ul>
              <p className="e-boundary">实际导体表面粗糙度、温度、镀层与磁导率频散都会影响高频损耗；精密设计请结合材料数据手册与场求解器。</p>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>理想均匀导体 · 未计表面粗糙度、温度漂移与镀层</span><span>铜 20 °C：ρ = 1.724e-8 Ω·m；δ ∝ 1/√f</span></footer>
    </div>
  </main>;
}
