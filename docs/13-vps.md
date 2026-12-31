# 13 · aistone.cv 自建 VPS 部署（Nginx 静态托管 + releases 原子切换）

> 2026-12 补入仓库：此前这些步骤与脚本只在 Mac 本地工作副本，仓库里没有。
> 如果 Mac 侧的 `scripts/deploy-vps.sh`、`docs/13-vps.md`、`docs/14-vps-agent-handoff.md` 更完整，请以 Mac 版为准并覆盖/合并本文件。

## 与另外两套线上地址的关系（不要混淆）

| 地址 | 托管 | 更新方式 |
| --- | --- | --- |
| <https://aistone.cv> | **自建 VPS（163.7.4.151）+ Nginx 静态文件** | 本地构建 → 上传 `web/dist` → 切换 `current`（本文档） |
| <https://bomkit.vercel.app> | Vercel（原生 GitHub 连接） | `git push codex/excel-first-compat` 自动构建部署 |
| <https://bomkit.peyoba660703.workers.dev> | Cloudflare Workers Static Assets | 同上，GitHub 连接自动构建 |

**Vercel / Cloudflare 的自动部署不代表 aistone.cv 已更新**；aistone.cv 必须走下面的 VPS 发布。

## 服务器布局

```
/var/www/aistone.cv/
├── releases/
│   ├── 20261231T061500Z/     # 每次发布一个唯一时间戳目录（内含 .release-ready 标记）
│   ├── ...
├── current -> releases/20261231T061500Z   # Nginx root 指向这里，原子切换
└── .deploy.lock              # 发布互斥锁目录（mkdir 原子，发布结束自动清理）
```

- 只上传静态产物 `web/dist`（含 `pyodide/` 运行时与 wheel），不传源码。
- 远端复检必需文件（`index.html`、`pyodide/bomcore-manifest.json`、`pyodide/pyodide.asm.wasm`）、
  拒绝含软链的产物、统一权限（目录 755 / 文件 644）。
- 切换用临时软链 + `mv -Tf` 原子替换 `current`；保留最近 3 个带 `.release-ready` 的版本。
- **发布不需要 reload Nginx**（root 指向 `current`，切换软链即生效）。

## Nginx

配置样例见仓库根 `nginx-aistone.conf`，服务器上放在 `/etc/nginx/conf.d/aistone.conf`。要点：

- `root /var/www/aistone.cv/current`，`try_files $uri $uri/ /index.html`（SPA 回退）。
- `.mjs` 强制 `application/javascript`，`.wasm` 强制 `application/wasm` 且关闭 gzip（Pyodide 必需）。
- `/assets/` 带内容哈希 → `immutable` 长缓存；`/pyodide/bomcore-manifest.json` → `no-store`。
- HTTPS 由 `certbot --nginx` 走 HTTP-01 申请并自动续期（certbot 会改写端口/证书段）。

## 发布（两种入口，同一流程）

### Mac（原版）

```bash
BOMKIT_VPS_HOST=163.7.4.151 BOMKIT_VPS_USER=root BOMKIT_VPS_PORT=<端口> \
  bash scripts/deploy-vps.sh
```

（先 `git pull --ff-only` 到要发布的提交；脚本内部调用 `cloudflare-build.sh` 构建。）

### Windows（本仓库 `scripts/deploy-vps.ps1`）

```powershell
$env:BOMKIT_VPS_HOST='163.7.4.151'
$env:BOMKIT_VPS_USER='root'
$env:BOMKIT_VPS_PORT='<端口>'
$env:BOMKIT_VPS_KEY="$HOME\.ssh\<私钥>"   # 可选；不填用 ssh 默认密钥/agent
powershell -ExecutionPolicy Bypass -File scripts\deploy-vps.ps1
```

常用开关：`-SkipBuild`（直接发布现有 `web/dist`）、`-SkipNpmInstall`（跳过 `npm ci`）、`-DryRun`（只打印将执行的步骤）。

Windows 脚本做的事与 Mac 版一致：

1. 构建：`core` 里 `python -m build --wheel --no-isolation` → `web` 里 `npm ci`、`node scripts/prepare-pyodide.mjs`、`npm run build`。
2. 本地复检 `web/dist`：必需文件存在、无 `private/` 路径、无 `*.xls/*.xlsx/*.rar`（与 `cloudflare-build.sh` 同一拦截规则）。
3. `tar` 打包 → `scp` 上传到 VPS `/tmp`。
4. `ssh` 执行远端脚本：持 `.deploy.lock` → 解包到 `releases/<UTC 时间戳>` → 复检 → `chmod` → `.release-ready`
   → 原子切 `current` → 清理超出保留数的旧版本 → 释放锁并删除临时包。

## 参数（环境变量）

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `BOMKIT_VPS_HOST` | VPS 地址 | 必填（如 `163.7.4.151`） |
| `BOMKIT_VPS_USER` | SSH 用户 | 必填（如 `root`） |
| `BOMKIT_VPS_PORT` | SSH 端口 | 必填 |
| `BOMKIT_VPS_KEY` | SSH 私钥路径 | 不填用 ssh 默认密钥/agent |
| `BOMKIT_VPS_ROOT` | 远端站点根 | `/var/www/aistone.cv` |
| `BOMKIT_VPS_KEEP` | 保留最近版本数 | `3` |

## 发布后验收

```bash
curl -s https://aistone.cv/pyodide/bomcore-manifest.json     # version 应变化
curl -s https://aistone.cv/ | grep -o 'assets/index-[^"]*\.js'  # 首页 chunk 引用应变化
curl -sI https://aistone.cv/pyodide/pyodide.asm.wasm | grep -i content-type   # application/wasm
```

前端细节可用对应 `assets/ExcelWorkspace-*.js` 是否包含新文案核对（例如「BOM清单」「追加「精度」列」）。
另外两条线上地址（Vercel / Cloudflare）也用同样方式各查一次，避免只更新了其中一个。

## 回滚

```bash
# 列出可用版本（最新的在最前）
ls -1dt /var/www/aistone.cv/releases/*/

# 把 current 原子切回指定版本（<STAMP> 换成目标目录名）
ln -sfn "releases/<STAMP>" /var/www/aistone.cv/current.next
mv -Tf /var/www/aistone.cv/current.next /var/www/aistone.cv/current
```

不需要 reload Nginx；回滚后同样用上面的验收命令确认 manifest/首页引用回到旧版本。

## 故障处理

- `another deploy holds .../.deploy.lock`：有发布在进行或上次异常中断。确认没有发布进程后
  `rm -rf /var/www/aistone.cv/.deploy.lock` 再重试。
- 远端 `artifact missing ...` / `artifact contains symlinks`：本地产物不完整或含软链，重新构建后再发布；失败时远端会自动删掉未就绪的 `releases/<stamp>` 目录。
- SSH 连不上：确认端口（非 22）、私钥权限与 `ssh -p <端口> <用户>@163.7.4.151` 能否登录。
