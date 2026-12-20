import { useState } from "react";
import { NumberField, SelectField } from "../components/ToolFields";
import { parseNonNegativeNumber } from "../lib/measure";
import {
  convertDataSize, convertDataUnit, dataUnitDefinition, formatDataSize, formatDataSummary,
  fromBytes, unitsForStandard, type DataStandard, type DataUnit,
} from "../features/datasize/dataSize";
import "../features/datasize/datasize.css";

const STANDARD_OPTIONS = [
  {value: "decimal", label: "十进制（1 KB = 1000 B）"},
  {value: "binary", label: "二进制（1 KiB = 1024 B）"},
];

const REFERENCE_ROWS = [
  ["1 KB", "1000 B"],
  ["1 KiB", "1024 B"],
  ["1 MB", "1000 KB"],
  ["1 MiB", "1024 KiB"],
  ["1 GB", "1000 MB"],
  ["1 GiB", "1024 MiB"],
];

function cleanMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

export function DataSizeWorkspace({active = true}: {active?: boolean}) {
  const [standard, setStandard] = useState<DataStandard>("decimal");
  const [unit, setUnit] = useState<DataUnit>("gb");
  const [text, setText] = useState("1");

  const unitOptions = unitsForStandard(standard).map(definition => ({
    value: definition.unit,
    label: `${definition.label}（${definition.symbol}）`,
  }));

  function changeStandard(next: DataStandard) {
    setStandard(next);
    setUnit(previous => convertDataUnit(previous, next));
  }

  let conversion: {
    summary: string;
    rows: {unit: DataUnit; label: string; value: string}[];
  } | null = null;
  let inputError = "";
  if (text.trim() !== "") {
    try {
      const value = parseNonNegativeNumber(text, "数据大小");
      const result = convertDataSize(value, unit);
      const counterpart = convertDataUnit(unit, standard === "decimal" ? "binary" : "decimal");
      const otherText = formatDataSummary(fromBytes(result.bytes, counterpart), counterpart);
      const otherLabel = standard === "decimal" ? "二进制" : "十进制";
      const rows: {unit: DataUnit; label: string; value: string}[] = [
        {unit: "byte", label: "字节（B）", value: formatDataSize(result.bytes, "byte")},
        ...result.decimal.filter(row => row.unit !== "byte").map(row => ({
          unit: row.unit,
          label: `十进制 · ${dataUnitDefinition(row.unit).label}（${dataUnitDefinition(row.unit).symbol}）`,
          value: formatDataSize(row.value, row.unit),
        })),
        ...result.binary.filter(row => row.unit !== "byte").map(row => ({
          unit: row.unit,
          label: `二进制 · ${dataUnitDefinition(row.unit).label}（${dataUnitDefinition(row.unit).symbol}）`,
          value: formatDataSize(row.value, row.unit),
        })),
      ];
      conversion = {
        summary: `${formatDataSummary(value, unit)} = ${otherText}（${otherLabel}）`,
        rows,
      };
    } catch (cause) {
      inputError = cleanMessage(cause, "换算失败，请检查输入。");
    }
  }

  return <main className="e-page e-grid-paper" id={active ? "main-content" : undefined}>
    <div className="e-wrap">
      <div className="e-intro">
        <div><p className="e-eyebrow">DATA SIZE · 存储容量换算</p><h1>KB 与 GB 换算器</h1>
          <p className="e-intro-copy">在 B、KB、MB、GB、TB 与 KiB、MiB、GiB、TiB 之间实时换算，同时给出十进制与二进制结果。</p></div>
        <div className="e-intro-meta"><p>1 KB = 1000 B　1 KiB = 1024 B</p><p className="e-mono">KB · MB · GB · TB ⇄ KiB · MiB · GiB · TiB</p></div>
      </div>
      <div className="ds-grid">
        <section className="e-block ds-result" aria-labelledby="ds-convert-title">
          <div className="e-block-head"><span className="e-block-no">01</span><h2 id="ds-convert-title">数据容量换算</h2></div>
          <div className="e-block-body">
            <div className="e-field-grid cols-2">
              <SelectField id="ds-standard" label="数据标准" value={standard} options={STANDARD_OPTIONS}
                onChange={value => changeStandard(value as DataStandard)} />
            </div>
            <div className="ds-input-row">
              <NumberField id="ds-value" label="数据数值" value={text} onChange={setText} />
              <SelectField id="ds-unit" label="输入单位" value={unit}
                onChange={value => setUnit(value as DataUnit)} options={unitOptions} />
            </div>
            <p className="e-boundary">输入数值与单位后立即换算；数值允许 0 与小数，负数无效。十进制使用 1000 进制（KB/MB/GB/TB，硬盘与网络标称常用），二进制使用 1024 进制（KiB/MiB/GiB/TiB，操作系统显示常用）；同时输出两种标准，避免混淆。</p>
            <div role="status" aria-live="polite" aria-atomic="true">
              {conversion && <p className="ds-summary">{conversion.summary}</p>}
              {!conversion && !inputError && <p className="e-block-note">输入数据数值并选择单位后立即显示换算结果。</p>}
            </div>
            {inputError && <p className="ds-error" role="alert">{inputError}</p>}
            {conversion && <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="数据容量换算结果表格，可横向滚动">
              <table className="e-result-table ds-table">
                <caption>{conversion.summary}</caption>
                <thead><tr><th scope="col">单位</th><th scope="col">数值</th></tr></thead>
                <tbody>
                  {conversion.rows.map(row => <tr key={row.unit}>
                    <th scope="row">{row.label}</th><td>{row.value}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>}
          </div>
        </section>
        <div className="ds-side">
          <section className="e-block" aria-labelledby="ds-reference-title">
            <div className="e-block-head"><span className="e-block-no">02</span><h2 id="ds-reference-title">常见容量换算</h2></div>
            <div className="e-block-body">
              <div className="e-result-table-scroll" tabIndex={0} role="region" aria-label="常见容量换算表格，可横向滚动">
                <table className="e-result-table ds-reference">
                  <caption>十进制与二进制基本关系</caption>
                  <thead><tr><th scope="col">项目</th><th scope="col">等于</th></tr></thead>
                  <tbody>
                    {REFERENCE_ROWS.map(([left, right]) => <tr key={left}>
                      <th scope="row">{left}</th><td>{right}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
          <section className="e-block" aria-labelledby="ds-note-title">
            <div className="e-block-head"><span className="e-block-no">03</span><h2 id="ds-note-title">数据容量说明</h2></div>
            <div className="e-block-body">
              <p className="ds-equation e-mono">1 GB = 1000 MB = 10^9 B</p>
              <ul className="ds-formulas">
                <li><strong>十进制</strong>：KB、MB、GB、TB 按 1000 进位；存储厂商与网络速率常用</li>
                <li><strong>二进制</strong>：KiB、MiB、GiB、TiB 按 1024 进位；操作系统文件大小常用</li>
                <li><strong>注意</strong>：Windows 显示的“GB”有时实际按 1024 进制计算；请以单位符号与标称为准</li>
                <li><strong>位与字节</strong>：1 B = 8 bit；本工具只换算字节容量，不含 bit/s 带宽换算</li>
              </ul>
              <p className="e-boundary">仅按 1000 或 1024 的整数幂换算，不涉及文件系统簇大小、压缩、开销或分区容量损失。</p>
            </div>
          </section>
        </div>
      </div>
      <footer className="e-page-foot"><span>仅字节容量换算 · 不含 bit/s 带宽、簇大小与压缩</span><span>十进制 1000 进制；二进制 1024 进制</span></footer>
    </div>
  </main>;
}
