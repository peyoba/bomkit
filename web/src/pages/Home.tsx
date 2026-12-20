import { ArrowRightOutlined } from "@ant-design/icons";
import { OutputExample } from "../components/OutputExample";
import type { AppRoute } from "../lib/navigation";

export function Home({onNavigate}: {onNavigate: (route: AppRoute) => void}) {
  return <main className="e-page e-grid-paper" id="main-content">
    <div className="e-wrap">
      <div className="e-tools-intro">
        <p className="e-eyebrow">AISTONE TOOLS · 硬件工程工具</p>
        <h1>硬件工程师的日常工具</h1>
        <p>提供 BOM 清单转换与物料候选匹配、电阻组合计算、PCB 走线载流估算、英制/公制长度换算、NTC 温度核查、RC 滤波器计算、功率单位换算、电容时间常数计算、波长频率换算、PCB 过孔载流估算、电压 dB 换算、数据容量换算、趋肤深度计算与三角函数计算。</p>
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
        <section className="e-block e-tool-card" aria-labelledby="rcfilter-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">06</span><span className="e-mono">RC · f_c · LPF / HPF</span></div>
          <h2 id="rcfilter-tool-title">RC 滤波器计算器</h2>
          <p>计算一阶 RC 低通/高通滤波器的截止频率与时间常数，查看指定频率下的增益、衰减与相移，或按目标截止频率反算 R、C。</p>
          <ul className="e-tool-features"><li>一阶低通 / 高通，Ω～MΩ、pF～F、Hz～MHz 自动换算</li><li>已知 R、C 求 f_c，或按目标 f_c 反算 C / R</li><li>指定频率的幅值增益、dB 衰减与相移</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("rcfilter")}>打开 RC 滤波器计算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">理想一阶 RC 模型，未计信号源内阻、负载与元件容差。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="power-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">07</span><span className="e-mono">W · mW · dBW · dBm</span></div>
          <h2 id="power-tool-title">W、dBW 与 dBm 转换计算器</h2>
          <p>在瓦、毫瓦、dBW 与 dBm 之间实时换算，并附常用 dBm 功率点对照。</p>
          <ul className="e-tool-features"><li>W / mW / dBW / dBm 四单位同步换算</li><li>支持负 dB 值与 dBm = dBW + 30</li><li>常用 dBm 功率点速查表</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("power")}>打开功率换算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">仅功率单位换算，不含阻抗、电压或电流换算。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="timeconstant-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">08</span><span className="e-mono">τ = R × C · 充放电</span></div>
          <h2 id="timeconstant-tool-title">电容时间常数计算器</h2>
          <p>由电阻与电容计算时间常数 τ，并估算充电/放电电压、达到目标电压所需时间与 5τ 稳定时间。</p>
          <ul className="e-tool-features"><li>τ = RC 与截止频率、10–90% 上升时间</li><li>充电 / 放电电压与达到目标电压所需时间</li><li>1τ～5τ 进度速查</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("timeconstant")}>打开时间常数计算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">理想一阶 RC 模型，未计信号源内阻、负载、ESR 与漏电。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="wave-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">09</span><span className="e-mono">λ = v / f · 频率 ↔ 波长</span></div>
          <h2 id="wave-tool-title">波长与频率换算器</h2>
          <p>按真空光速、同轴/微带速度因子或自定义波速，在频率与波长之间双向实时换算。</p>
          <ul className="e-tool-features"><li>Hz～THz 与 km～nm 同步换算</li><li>真空 c、同轴 VF 0.66、微带 VF 0.50 与自定义波速</li><li>周期 T = 1/f 与常用频率波长速查</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("wave")}>打开波长与频率换算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">理想平面波，未计色散、波导截止、阻抗与反射。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="via-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">10</span><span className="e-mono">VIA · I · ΔT · R</span></div>
          <h2 id="via-tool-title">PCB 过孔载流计算器</h2>
          <p>按成品孔径、孔壁镀铜与过孔数量，估算单孔/总最大载流、预计温升、直流电阻、压降与功耗。</p>
          <ul className="e-tool-features"><li>正向温升 → 载流、反向电流 → 温升</li><li>内层 / 外层模型与多孔并联</li><li>孔壁电阻、压降与功耗估算</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("via")}>打开过孔载流计算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">IPC-2221 过孔截面类比估算，未计铺铜散热与脉冲/熔断。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="voltage-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">11</span><span className="e-mono">V · mV · µV · dBV · dBuV</span></div>
          <h2 id="voltage-tool-title">V、dBV 与 dBuV 转换计算器</h2>
          <p>在伏特、毫伏、微伏、dBV 与 dBuV 之间实时换算，并附常用 dBuV 电平对照。</p>
          <ul className="e-tool-features"><li>V / mV / µV / dBV / dBuV 同步换算</li><li>支持负 dB 值与 dBuV = dBV + 120</li><li>常用 dBuV 电平参考表</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("voltage")}>打开电压 dB 换算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">仅电压单位换算，不含功率、阻抗或电流换算。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="datasize-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">12</span><span className="e-mono">B · KB · MB · GB · TB</span></div>
          <h2 id="datasize-tool-title">KB 与 GB 换算器</h2>
          <p>在 B、KB、MB、GB、TB 与 KiB、MiB、GiB、TiB 之间实时换算，同时输出十进制与二进制结果。</p>
          <ul className="e-tool-features"><li>十进制 1000 进制与二进制 1024 进制</li><li>输入单位随标准自动映射</li><li>常见容量关系速查</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("datasize")}>打开数据容量换算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">仅字节容量换算，不含 bit/s 带宽、簇大小与压缩。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="skin-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">13</span><span className="e-mono">δ = √(ρ / πfμ)</span></div>
          <h2 id="skin-tool-title">趋肤深度计算器</h2>
          <p>按频率、材料电阻率与相对磁导率计算趋肤深度 δ，适用于 PCB 铜箔、线缆与射频导体损耗估算。</p>
          <ul className="e-tool-features"><li>铜 / 铝 / 金 / 银预设与自定义电阻率</li><li>Hz～THz 与相对磁导率可调</li><li>铜材 50 Hz～1 GHz 速查表</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("skin")}>打开趋肤深度计算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">理想均匀导体，未计表面粗糙度、温度漂移与镀层。</span>
        </section>
        <section className="e-block e-tool-card" aria-labelledby="trig-tool-title">
          <div className="e-tool-card-head"><span className="e-block-no">14</span><span className="e-mono">sin · cos · tan · asin</span></div>
          <h2 id="trig-tool-title">三角函数计算器</h2>
          <p>在度与弧度之间计算 sin、cos、tan，或由 asin、acos、atan 反算角度，并附常用特殊角速查。</p>
          <ul className="e-tool-features"><li>角度 → sin / cos / tan</li><li>asin / acos / atan → 度与弧度</li><li>常用特殊角表与无定义提示</li></ul>
          <button type="button" className="e-btn e-btn-lg" onClick={() => onNavigate("trig")}>打开三角函数计算器<ArrowRightOutlined aria-hidden="true" /></button>
          <span className="e-boundary">仅数学三角函数计算，不含三角形边长求解。</span>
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
