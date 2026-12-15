# 09 · 个人项目的GitHub → Vercel部署

- GitHub仓库：[peyoba/bomkit](https://github.com/peyoba/bomkit)，个人公开仓库。
- Vercel个人空间：peyobas-projects，当前Hobby套餐；未升级套餐。
- Vercel项目：bomkit，原生连接GitHub仓库。
- 生产分支：codex/excel-first-compat。保留原main及其独立开发历史，不强推替换。
- Node版本：22.x。Root Directory留空（仓库根），Framework为Other/null。

## 构建与资源

vercel.json指定npm --prefix web ci --include=dev安装，随后bash scripts/vercel-build.sh，输出web/dist。

构建脚本选择可用的Python≥3.10并创建独立构建环境，使用core/requirements-build.txt的固定工具版本重新打wheel，再运行prepare:pyodide和前端build。因此GitHub中无需存放WASM/wheel，也不会沿用本机未提交的运行时。当前本机已做干净源码副本构建验证（NPM依赖复用本机安装；无本机wheel或私有样例）。云端NPM安装、Python选择、完整构建仍以实际部署日志为准。

运行时在同源根路径/pyodide提供，manifest使用no-store响应头；部署域名必须根路径承载应用。Vercel仅托管静态产物，无Python服务端函数或数据库。

## 数据与验收

不将公司来源的样例、物料库、模板或生成结果提交/上传。Git部署只读取已提交文件，.gitignore与.vercelignore进一步保护本机数据。页面使用时文件仍在浏览器本地解析、查库和导出。

预览/生产反馈工具栏关闭，避免给本机处理流程额外注入反馈脚本；不启用Analytics等附加服务。账号原有登录/部署保护不擅自关闭。

每次推送生产分支由原生GitHub连接触发构建。发布成功需同时核对：Vercel状态READY、Git提交SHA/分支正确、线上首页/manifest/WASM返回正常，以及仅合成数据的浏览器转换和下载。不得把BUILDING或仅Git推送成功报为上线完成。

## 已验证的公开地址

[bomkit.vercel.app](https://bomkit.vercel.app)

2026-09-09，GitHub提交036fb611经原生Git连接自动部署成功，Vercel状态READY，GitHub Vercel检查success。公网Excel模式15组合成场景及可选网页模式3组全部通过，含5000行、Excel下载回读、坏输入、原公司样式流程；外部请求/上传记录均0。首页和WASM返回200，WASM MIME正确，引擎manifest响应no-store。没有使用真实公司样例进行公网测试。
2026-11-24，提交 `c9e49b7`→`fcc0423`→`3fad85b`→`dcb7306` 经同一连接自动部署（引擎 manifest version 随之变为 `9bc2a13777737d6c`，wheel 内已含 `bomcore/lineage.py`）。线上核对：首页/索引 chunk 200 且前端含"上一版成品 BOM / 物料参考表"上传位；`/pyodide/bomcore-manifest.json` 返回 no-store；Chromium + 真实 Pyodide 走一遍合成数据（嘉立创新版 BOM + 上一版成品 BOM + 金蝶物料库）→ 下载 → 回读：13 列公司模板（含备注、原始BOM型号）、PCBA 名称/型号从上一版继承、499Ω 参数命中、旧码 99.99.999.99999 改配 01.01.001.00873、两条上一版继承、DNP+位号数量不一致行被标注。仅使用合成数据，未上传任何公司样例。

同批发布修复了两处只在真实/生产路径暴露的缺陷：候选区复制单元格样式抛 `StyleProxy`（真实 148 行嘉立创 BOM 触发）、网页固定传 `sort_mode="auto"` 被入口拒绝（会使线上"生成 Excel"整体不可用）。

> 注（2026-12，口径变更，非本节历史记录的一部分）：公司规则 v2 主表已改为默认 12 列对齐本地模板，`原始BOM型号（核对后删）` 列由网页复选框 `include_raw_model` 控制、默认不附带；上段"13 列公司模板（含备注、原始BOM型号）"是当时线上核对结论。现行规范见 [docs/02-contracts.md](02-contracts.md) 附录 A.2–A.4。
2026-12-15，提交 `05b1442` 经同一连接自动部署成功。线上核对：`/pyodide/bomcore-manifest.json` 200 且 `no-store`（version `34a504ed4b55f3a3`），`pyodide.asm.wasm` 与 `openpyxl-3.1.5` wheel 均 200；线上前端 `ExcelWorkspace` chunk 含新复选框 `excel-raw-model`（网页端默认导出 12 列，勾选后 13 列）；Chromium + 真实 Pyodide 用合成数据跑完 16 组用例（主表逐格回读、可选附表、5000 行、坏输入、原网页入口）全部通过，external/uploads/pageErrors 均 0。仅使用合成数据，未上传任何公司样例。

后续推送相同生产分支会继续自动部署；本次地址说明更新不改变应用代码。个人项目用途改变时需自行重新核对套餐使用规则。
