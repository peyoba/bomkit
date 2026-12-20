# Aistone 工具箱：工具模块与边界

网站总品牌已确定为 **Aistone 工具箱（Aistone Tools）**，介绍为“硬件工程师的日常工具”。BOMKit 保留为 BOM 模块名称；仓库、CLI、Python 包和部署项目不随网站品牌更名。

## 入口与边界

- `/`：工具首页。
- `/#bom/excel`：BOM 默认 Excel 转换；`/#bom/review`：BOM 可选网页校对。
- `/#resistance`：电阻计算器。
- `/#trace-width`：PCB 走线线宽与电流计算器。
- `/#unit`：英制与公制尺寸转换器。
- `/#ntc`：NTC 电阻值与温度核查表。
- `/#rc-filter`：RC 滤波器计算器。
- `/#power`：W、dBW 与 dBm 转换计算器。
- `/#time-constant`：电容时间常数计算器。
- `/#wavelength`：波长与频率换算器。
- `/#via-current`：PCB 过孔载流计算器。
- `/#voltage-db`：V、dBV 与 dBuV 转换计算器。
- `/#data-size`：KB 与 GB 换算器。
- `/#skin-depth`：趋肤深度计算器。
- `/#trig`：三角函数计算器。

采用 hash 导航，不新增依赖、不需要服务端 rewrite。保留当前 pathname 和 query；浏览器前进/后退、分享地址和刷新均可定位入口。顶栏平铺十四个入口（BOM 工具、电阻计算器、走线计算器、尺寸转换、NTC 核查、RC 滤波、功率换算、时间常数、波长换算、过孔载流、电压 dB、数据大小、趋肤深度、三角函数），导航始终独占一行并在窄屏自动换行。BOM 转换活动期间禁止切换，沿用原有下载保护。历史记录带站内位置标记；忙碌期间前进/后退会恢复原位置，不改写目标记录，结束后仍可正常遍历工具历史。

BOM 的两个子入口仍共用原 `sessionStore` 和惰性 Worker 单例。十三个独立工具页面（电阻、走线、尺寸转换、NTC、RC 滤波、功率换算、时间常数、波长换算、过孔载流、电压 dB、数据大小、趋肤深度、三角函数）只依赖 React、各自 `features/` 下的计算函数、局部 CSS 与共享的 `ToolFields` / `measure` 工具函数；没有对 BOM 文件、store、Worker 或 Pyodide 的引用，并按路由分别懒加载。

首次打开任一独立工具后，切换时仅隐藏该实例，保留当前页面内的参数与结果；不使用全局变量、localStorage 或云存储。BOM 文件和草稿继续由原会话 store 保留。刷新页面会清空临时状态。隐藏页面不占用 `main-content` 锚点；BOM 子导航只在首页与 BOM 路由显示。

## 新增独立工具（走线 / 尺寸转换 / NTC / RC 滤波 / 功率换算 / 时间常数 / 波长换算 / 过孔载流 / 电压 dB / 数据大小 / 趋肤深度 / 三角函数）

### PCB 走线线宽与电流计算器（`/#trace-width`）

- 计算核心：`web/src/features/trace/traceWidth.ts`；页面：`web/src/pages/TraceWorkspace.tsx`；样式：`web/src/features/trace/trace.css`。
- 输入：电流（A）、允许温升（°C）、铜厚（0.5/1/2/3 oz，对应 17.5/35/70/105 µm 与 0.689/1.378/2.756/4.134 mil）、层别（外层/内层）；反向支持线宽 + 允许温升求最大载流，或线宽 + 电流求预计温升；线宽可用 mm 或 mil 输入。
- **IPC-2221**：`I = k · ΔT^0.44 · A^0.725`，A 为截面积（mil²），`k = 0.048`（外层）/ `0.024`（内层）；反解线宽、最大载流与温升均在同一单位体系内推导。
- **IPC-2152**：采用 Brooks & Adam（2015，Table 3-1）对 IPC-2152 数据的闭合拟合 `ΔT = K · I^a · W^b · Th^c`（I 为 A，W/Th 为 mil，ΔT 为 °C）：外层 `K=215.3, a=2, b=-1.15, c=-1`；内层按最接近标称铜厚档位取系数（0.5 oz: `120, 2, -1.10, -1.52`；1 oz: `200, 1.9, -1.10, -1.52`；2 oz: `300, 2, -1.15, -1.52`；3 oz: `262.5, 1.9, -1.15, -1.52`）。该拟合与 KiCad `pcb_calculator` 的 `track_width_calculations` 公开实现一致，参考值写入单元测试。
- 两种标准是独立模型，结果并排展示且不同属正常现象；页面明确写出 IPC-2221 为保守估算、IPC-2152 为闭合拟合。均未覆盖脉冲/熔断、敷铜散热、过孔、邻近走线与高频效应，设计需留裕量。
- 边界：所有输入必须为正有限数；铜厚只提供 0.5/1/2/3 oz 档位；结果按 5 位有效数字展示，修改参数不会让旧结果冒充新计算，清空只清结果。

### 英制与公制尺寸转换器（`/#unit`）

- 计算核心：`web/src/features/unit/unitConverter.ts`；页面：`web/src/pages/UnitWorkspace.tsx`；样式：`web/src/features/unit/unit.css`。
- 只做长度换算：mm、cm、m、µm、mil、inch；使用精确定义值 `1 in = 25.4 mm`、`1 mil = 0.0254 mm`；不涉及铜厚 oz、AWG 线规或面积换算。
- 两侧输入框均可编辑：任一侧修改数值或单位后，另一侧输入框与全部单位结果同步；另提供“互换”按钮交换两侧方向。分数英寸换算支持任意整数分子/分母（分母 > 0），输出十进制英寸、mm、mil；另提供常用 PCB 线宽（4/5/6/8/10/12/15/20 mil）速查。
- 浮点展示按有效数字裁剪，避免 `0.30000000000000004` 之类尾差；空白输入不报错，非法数字给出中文错误；数值允许 0 与负数。

### NTC 电阻值与温度核查表（`/#ntc`）

- 计算核心：`web/src/features/ntc/ntc.ts`；页面：`web/src/pages/NtcWorkspace.tsx`；样式：`web/src/features/ntc/ntc.css`。
- B 值模型：`R(T) = R25 · exp(B · (1/T − 1/T0))`，`T0 = 298.15 K`，`T = °C + 273.15`；反查温度为其逆运算。Steinhart–Hart：`1/T = A + B·lnR + C·(lnR)^3`，反查直接求解，正查阻值对 `lnR` 做单调区间二分。
- 核查表默认 `-40 °C ～ 125 °C`、步进 `1 °C`（166 行），步进与范围可调；行数上限 500，超出给出中文错误。默认参数为 10 kΩ / B3950；Steinhart–Hart 示例系数仅在 25 °C、10 kΩ 处对齐，页面提示必须替换为数据手册值。
- 容差带：B 值模型取 R25 容差与 B 值容差四个角点的最坏情况包络（不是统计分布）；Steinhart–Hart 模式按整体阻值倍率 ±阻值容差% 简化估算。
- 实测电阻核查：只填实测电阻时反算温度；同时填实测温度时给出标称值、允许上下限、相对偏差、反算温度与实测温度之差，并判定在范围内 / 高于上限 / 低于下限。边界（等于上下限）视为范围内。
- 数据合规：只使用通用公式与用户输入，不内置任何公司来源或厂商私有 R-T 表；页面提示控制激励电流，避免 I²R 自热导致读数偏低。

### RC 滤波器计算器（`/#rc-filter`）

- 计算核心：`web/src/features/rcfilter/rcFilter.ts`；页面：`web/src/pages/RcFilterWorkspace.tsx`；样式：`web/src/features/rcfilter/rcfilter.css`。
- 范围：一阶 RC 低通（LPF）与高通（HPF）；电阻单位 Ω / kΩ / MΩ，电容单位 pF / nF / µF / mF / F，频率单位 Hz / kHz / MHz。
- 公式：`f_c = 1 / (2πRC)`、`ω_c = 2πf_c`、`τ = RC`；低通 10–90% 阶跃上升时间 `t_r ≈ τ·ln(9) ≈ 2.197τ`（仅低通展示）。低通 `|H| = 1/√(1+(f/f_c)²)`、相移 `−atan(f/f_c)`；高通 `|H| = (f/f_c)/√(1+(f/f_c)²)`、相移 `atan(f_c/f)`。增益 dB 为 `20log10(|H|)` 带符号，衰减为 `−dB`；截止频率处 `|H| ≈ 0.7071`、`−3.01 dB`。
- 模式：已知 R、C 求 f_c；已知 f_c、R 反算 `C = 1/(2π f_c R)`；已知 f_c、C 反算 `R = 1/(2π f_c C)`。信号频率留空只算 f_c、τ 与上升时间；填写后追加相对频率、幅值、增益、衰减与相移。
- 边界：输入必须为正有限数；结果按 5 位有效数字展示；理想一阶 RC 模型，未计信号源内阻、负载、元件容差与寄生参数；修改参数不会让旧结果冒充新计算，清空只清结果。

### W、dBW 与 dBm 转换计算器（`/#power`）

- 计算核心：`web/src/features/power/powerConverter.ts`；页面：`web/src/pages/PowerWorkspace.tsx`；样式：`web/src/features/power/power.css`。
- 范围：W（瓦）、mW（毫瓦）、dBW（以 1 W 为参考）与 dBm（以 1 mW 为参考）四种单位实时互换；`dBm = dBW + 30`、`1 W = 1000 mW`。
- 公式：`P(dBm) = 10 · log10(P / 1 mW)`、`P(dBW) = 10 · log10(P / 1 W)`、`P(W) = 10^(dBW/10) = 10^((dBm − 30)/10)`。
- 页面提供输入数值 + 单位即时换算、四单位结果表与常用 dBm 功率点（−30 ～ 40 dBm）参考表；结果按 6 位有效数字展示。
- 边界：W / mW 输入必须大于 0；dBW / dBm 允许任意有限实数（含 0 与负值）；溢出或下溢（如超大 dB 值、线性功率乘 1000 溢出）给出范围错误；仅功率单位换算，不含阻抗、电压或电流换算。

### 电容时间常数计算器（`/#time-constant`）

- 计算核心：`web/src/features/timeconstant/timeConstant.ts`；页面：`web/src/pages/TimeConstantWorkspace.tsx`；样式：`web/src/features/timeconstant/timeconstant.css`。
- 范围：电阻 Ω / kΩ / MΩ、电容 pF / nF / µF / mF / F、时间 ns / µs / ms / s；计算 `τ = R × C`、`f_c = 1/(2πτ)`、10–90% 上升时间 `≈ τ·ln(9)` 与 `5τ` 稳定时间。
- 充放电：充电 `V(t) = Vs·(1 − e^(−t/τ))`、`t = −τ·ln(1 − Vt/Vs)`（`0 ≤ Vt < Vs`）；放电 `V(t) = V0·e^(−t/τ)`、`t = −τ·ln(Vt/V0)`（`0 < Vt ≤ V0`）。支持给定时间求电压/进度，或给定目标电压求时间与 `t/τ` 倍数；附 1τ～5τ 充电进度与放电剩余比例速查表。
- 边界：电阻、电容与电压必须大于 0；经过时间允许 0；结果按 5 位有效数字展示；理想一阶 RC 模型，未计信号源内阻、负载、元件容差、ESR、介质吸收与漏电；修改参数不会让旧结果冒充新计算，清空只清结果。

### 波长与频率换算器（`/#wavelength`）

- 计算核心：`web/src/features/wave/waveConverter.ts`；页面：`web/src/pages/WaveWorkspace.tsx`；样式：`web/src/features/wave/wave.css`。
- 范围：频率 Hz / kHz / MHz / GHz / THz，波长 km / m / cm / mm / µm / nm；`λ = v / f`、`f = v / λ`、周期 `T = 1/f`。
- 波速：真空/空气 `c = 299792458 m/s`；同轴电缆 `VF 0.66`；微带线/PCB `VF 0.50`；自定义波速（m/s，`VF = v/c`）。介质中 `v = c × VF`。
- 页面支持频率 → 波长、波长 → 频率双向实时换算，输出 5 个频率单位、6 个波长单位与周期，并附真空常用频率波长速查表。
- 边界：频率、波长与自定义波速必须大于 0；结果按 8 位有效数字展示；理想平面波单一介质，未计色散、波导截止、阻抗与反射；自定义 VF 可大于 1，不额外限制。

### PCB 过孔载流计算器（`/#via-current`）

- 计算核心：`web/src/features/via/viaCurrent.ts`；页面：`web/src/pages/ViaWorkspace.tsx`；样式：`web/src/features/via/via.css`。
- 几何：成品孔径 D（mm/mil）、孔壁镀铜厚度 t（µm/mil）、过孔长度 L（mm/mil）、过孔数量 N（≥1 整数）；单孔孔壁铜截面积 `A = π·t·(D+t)`（mil²），总铜面积按 N 孔并联。
- 载流：采用 IPC-2221 经验式 `I = k·ΔT^0.44·A^0.725` 套用单孔孔壁截面积，内层 `k = 0.024`（默认、保守）、外层 `k = 0.048`；反向 `ΔT = (I / (k·A^0.725))^(1/0.44)`，其中 I 为单孔电流（总电流 / N）。
- 电阻与压降：`R = ρL/A`，`ρ = 1.724e-8 Ω·m`（20 °C 铜）；总电阻 `R/N`，满载压降与功耗按总电流计算；结果按 5 位有效数字展示。
- 边界：所有几何、数量、温升/电流必须为正有限数；IPC-2221 并未单独规定过孔载流公式，本工具为保守截面类比估算，未计焊盘/铺铜散热、脉冲/熔断、热循环、电迁移与孔壁空洞。

### V、dBV 与 dBuV 转换计算器（`/#voltage-db`）

- 计算核心：`web/src/features/voltage/voltageConverter.ts`；页面：`web/src/pages/VoltageWorkspace.tsx`；样式：`web/src/features/voltage/voltage.css`。
- 范围：V / mV / µV / dBV / dBuV 实时互换；`dBV = 20·log10(V/1 V)`、`dBuV = 20·log10(V/1 µV) = dBV + 120`。
- 页面提供输入数值 + 单位即时换算、五单位结果表与常用 dBuV 电平（0～160 dBuV）参考表；结果按 6 位有效数字展示。
- 边界：V / mV / µV 必须大于 0；dBV / dBuV 允许任意有限实数（含 0 与负值）；溢出/下溢给出范围错误；仅电压单位换算，不含功率、阻抗或电流换算。

### KB 与 GB 换算器（`/#data-size`）

- 计算核心：`web/src/features/datasize/dataSize.ts`；页面：`web/src/pages/DataSizeWorkspace.tsx`；样式：`web/src/features/datasize/datasize.css`。
- 范围：B、KB、MB、GB、TB（十进制 1000 进制）与 KiB、MiB、GiB、TiB（二进制 1024 进制）；`1 KB = 1000 B`、`1 KiB = 1024 B`。
- 页面支持十进制/二进制标准切换，输入单位自动映射（KB↔KiB、MB↔MiB 等），结果表同时列出两种标准全部单位；摘要给出对应另一标准等值；结果按 8 位有效数字展示。
- 边界：允许 0 与小数，负数无效；溢出给出范围错误；仅字节容量换算，不含 bit/s 带宽、簇大小、压缩或分区容量损失。

### 趋肤深度计算器（`/#skin-depth`）

- 计算核心：`web/src/features/skin/skinDepth.ts`；页面：`web/src/pages/SkinDepthWorkspace.tsx`；样式：`web/src/features/skin/skin.css`。
- 公式：`δ = sqrt(ρ / (π·f·μ0·μr))`，`μ0 = 4π×10^-7 H/m`；电导率 `σ = 1/ρ`；频率单位 Hz / kHz / MHz / GHz / THz。
- 材料：铜 `1.724e-8 Ω·m`、铝 `2.65e-8 Ω·m`、金 `2.44e-8 Ω·m`、银 `1.59e-8 Ω·m` 与自定义电阻率（支持科学计数法）；相对磁导率 μr 可调；附铜材 50 Hz～1 GHz 速查表。
- 边界：频率、电阻率与相对磁导率必须大于 0；结果按 5 位有效数字展示；理想均匀导体模型，未计表面粗糙度、温度漂移、磁导率非线性与镀层。

### 三角函数计算器（`/#trig`）

- 计算核心：`web/src/features/trig/trigCalculator.ts`；页面：`web/src/pages/TrigWorkspace.tsx`；样式：`web/src/features/trig/trig.css`。
- 模式：三角函数（角度 → sin、cos、tan）与反三角函数（asin、acos、atan → 度与弧度）；角度支持度 / 弧度、负值与超过 360°。
- 边界：asin / acos 输入值须在 [-1, 1]；tan 在 cos θ ≈ 0（90°、270° 等）显示“无定义”；结果按 8 位有效数字展示并归一化 0、±1 附近浮点尾差；仅数学计算，不含三角形边长求解。

## 电阻功能迁移来源

- 原仓库：<https://github.com/peyoba/resistance-calculator>
- 来源版本：`e51c934f9b5600f9a9aa58af3a6744465c43fd1b`（main）。
- `index.html` 的原生 JS 计算逻辑移至 `web/src/features/resistance/calculator.ts`；`assets/circuit.png` 复制为同模块静态资源，原仓库未修改。
- UI 改为与 BOMKit 相同的视觉风格、三块独立表单及带单位的结果表，不带入原有全局 CSS 或 DOM 事件绑定。

保留 77 个阻值及枚举顺序、单电阻和两电阻并联支路：

| 模式 | 公式 | 匹配窗口 |
|---|---|---|
| 反馈分压，单电阻/含并联 | `Vout = VFB × (1 + R1/R2)` | 等于或高于目标，差值小于精度 |
| 普通分压，单电阻 | `Vout = VCC × R2/(R1+R2)` | 目标两侧绝对差值小于精度，或精确相等 |
| 普通分压，含并联 | 同上 | 等于或高于目标，差值小于精度 |
| 目标阻值 | `R = Ra × Rb/(Ra+Rb)` | 等于或低于目标，差值小于精度 |

明确修正：普通单电阻分压不重复相同行；含并联电压结果严格限制 100 组（原代码 `count > 100` 会超限）；空/非有限/负数与非物理电压组合有错误提示；无结果改为中文说明；“关闭窗口”改用网站导航，不再调用 `window.close()`。

结果标明计算时的目标与精度，修改参数不会让旧结果冒充新计算；清空只清除结果。精度为搜索窗口，**不是元件制造公差或电路精度保证**。内置库并非完整 E96，实际选型需另外核对功耗、容差和负载。

## 验证命令

在 `web` 目录运行：

```sh
npm test
npm run lint
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
# 另开终端
npm run test:e2e:tools
npm run test:e2e
npm run test:e2e:ui
```

单元测试覆盖十三个工具的计算公式与边界：电阻（并联等效、方向/精度边界、零精度、无结果、100 组上限）、走线（IPC-2221 与 IPC-2152 参考值、正反算互逆、单调性、铜厚档位与无效输入）、尺寸转换（精确系数、往返、双向输入与互换、分数约分/进位/负数、格式尾差）、NTC（B 值与 Steinhart–Hart 参考值、正反查互逆、容差带四角点、1 °C 步进表、500 行上限、实测判定与边界）、RC 滤波（截止频率、时间常数、上升时间、低通/高通幅值与相位参考值、反算互逆、单位换算、格式化与无效输入）、功率换算（W / mW / dBW / dBm 参考值、dBm = dBW + 30、正反算往返、负 dB 值、线性单位校验、溢出/下溢与格式化）、电容时间常数（τ = RC、单位换算、截止频率与上升时间、充放电电压/时间、目标电压边界、τ 进度与格式化）、波长频率（c = 299792458 m/s、λ = v/f 与 f = v/λ、Hz～THz 与 km～nm 往返、介质预设与自定义波速、周期格式化与边界）、过孔载流（孔壁圆环截面积、内/外层 k、多孔并联、电阻/压降/功耗、正反算互逆与数量校验）、电压 dB（V/mV/µV/dBV/dBuV 参考值、dBuV = dBV + 120、负 dB、线性校验与溢出）、数据容量（1000/1024 进制、1 GB/1 GiB 对照、单位映射、0/小数与溢出）、趋肤深度（铜 50 Hz～1 GHz 参考值、材料预设、自定义电阻率、μr 与溢出）、三角函数（特殊角、弧度/负角、tan 无定义、反三角定义域）；另有各工具页面交互测试、十四入口导航/草稿保留/单 `main-content` 测试。工具 E2E 在真实浏览器验证首页与十四入口、十三个工具计算、不加载 BOM/Pyodide（独立工具阶段）、路由前进/后退/刷新、BOM 与工具草稿隔离，以及 320～1440px 布局。报告/截图写入 `PI_SCRATCH_DIR`；CI 可指定 `BOMKIT_TOOLS_E2E_OUTPUT`。BOM 原有 E2E 继续使用真正 Pyodide 和公开合成数据，不启用私有样例。

本地验收不代表生产发布成功。推送 `codex/excel-first-compat` 沿用原生 GitHub → Vercel 自动部署；必须核对提交 SHA、生产部署完成状态和线上功能，不能只看本地构建或 Git 推送成功。部署方式见 `docs/09-vercel.md`。

## 本地验收结果

- 前端单元与页面测试：275 项通过，6 项需私有样例的测试跳过（37 个测试文件）；Lint 无警告/错误，TypeScript 与生产构建通过。
- Python 核心与部署脚本：沿用上次验收（192 项 + 9 个 subtest）；本次未修改 Python 业务代码。
- 工具 E2E（`npm run test:e2e:tools`）：22 个流程、86 项布局检查通过；独立工具阶段无外部请求、无上传、无页面错误，十二个新工具页面末尾断言未加载任何 Pyodide / BOM 模块；报告 `passed: true`。
- 原 BOM UI E2E（`npm run test:e2e:ui`）：5 个流程、23 项布局检查通过（首页含十四个工具卡片、顶栏十四项换行布局）。
- 生产发布：本地验收不代表生产发布成功；推送 `codex/excel-first-compat` 沿用原生 GitHub → Vercel 自动部署，必须核对提交 SHA、生产部署完成状态和线上功能，部署方式见 `docs/09-vercel.md`。
