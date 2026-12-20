import { ArrowRightOutlined } from "@ant-design/icons";
import { OutputExample } from "../components/OutputExample";
import type { AppRoute } from "../lib/navigation";

export function Home({onNavigate}: {onNavigate: (route: AppRoute) => void}) {
  return <main className="e-page e-grid-paper" id="main-content">
    <div className="e-wrap">
      <div className="e-tools-intro">
        <p className="e-eyebrow">AISTONE TOOLS · 硬件工程工具</p>
        <h1>硬件工程师的日常工具</h1>
        <p>提供 BOM 清单转换与物料候选匹配、电阻组合计算、PCB 走线载流估算、英制/公制长度换算与 NTC 温度核查。</p>
      </div>
      <div className="e-tool-grid">
        <section className="e-block e-tool-card" aria-labelledby="bom-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">01</span><span className="e-mono">BOMKit · BOM → XLSX</span></div>
          <h2 id="bom-tool-title">BOM 整理与转换</h2>
          <p>导入 EDA 导出的 BOM，按规则归并同类物料，可结合本地物料库匹配候选，生成 PCBA Excel 表格用于后续校对。</p>
          <ul className="e-tool-features"><li>同类物料归并、数量汇总与位号排序</li><li>物料库匹配与候选展开</li><li>Excel 导出与可选网页校对</li></ul>
          <button type="button" className="e-btn e-btn-primary e-btn-lg" onClick={() => onNavigate("excel")}>开始转换<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">支持已验证的嘉立创 EDA、Altium、Cadence BOM 导出格式。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="resistance-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">02</span><span className="e-mono">V · Ω · R1 / R2</span></div>
          <h2 id="resistance-tool-title">电阻计算与选型</h2>
          <p>根据供电电压、反馈基准电压或目标阻值，搜索单电阻及并联组合，计算对应的输出电压与等效阻值。</p>
          <ul className="e-tool-features"><li>电源反馈分压与普通电阻分压</li><li>单电阻及双电阻并联组合</li><li>按目标电压或阻值偏差筛选</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("resistance")}>打开电阻计算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">内置 77 个常用阻值，范围 100 Ω ～ 910 kΩ。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="trace-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">03</span><span className="e-mono">IPC-2221 / IPC-2152</span></div>
          <h2 id="trace-tool-title">PCB 走线线宽与电流计算器</h2>
          <p>根据电流、允许温升、铜厚与层别估算最小线宽，或按线宽反算最大载流与预计温升。</p>
          <ul className="e-tool-features"><li>IPC-2221 与 IPC-2152 拟合双标准结果</li><li>外层 / 内层与 0.5～3 oz 铜厚</li><li>最小线宽、最大载流与预计温升</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("trace")}>打开走线计算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">结果为工程估算，未含瞬态、敷铜散热与高频效应。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="unit-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">04</span><span className="e-mono">mm · µm · mil · in</span></div>
          <h2 id="unit-tool-title">英制与公制尺寸转换器</h2>
          <p>两侧均可输入，在毫米、厘米、米、微米、密耳与英寸之间实时双向换算，并支持分数英寸与常用 PCB 线宽速查。</p>
          <ul className="e-tool-features"><li>两侧均可输入，支持一键互换方向</li><li>分数英寸（最近 1/64）换算</li><li>常用 PCB 线宽 mil ↔ mm 速查</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("unit")}>打开尺寸转换器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">仅长度换算；1 in = 25.4 mm、1 mil = 0.0254 mm 为精确值。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="ntc-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">05</span><span className="e-mono">R25 · B · R(T)</span></div>
          <h2 id="ntc-tool-title">NTC 电阻值与温度核查表</h2>
          <p>按 R25 与 B 值或 Steinhart–Hart 三系数生成 1 °C 步进核查表，反查温度并判定实测电阻是否在容差内。</p>
          <ul className="e-tool-features"><li>B 值方程 / Steinhart–Hart 三系数</li><li>−40 °C ～ 125 °C 核查表，默认 1 °C 步进</li><li>实测电阻反查温度与容差判定</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("ntc")}>打开 NTC 核查表<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">示例系数与通用公式仅作估算，请以数据手册为准。</span>
        </section>
      </div>
      <details className="e-home-example">
        <summary>查看 Excel 导出示例</summary>
        <OutputExample />
      </details>
      <footer className="e-page-foot"><span>Aistone 工具箱 · 硬件工程辅助工具</span><span>文件解析与计算均在浏览器本地完成</span></footer>
    </div>
  </main>;
}
