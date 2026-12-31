#requires -Version 5.1
<#
aistone.cv 发布脚本（Windows PowerShell 版）：本地构建 → 打包 → 上传 VPS → releases/ 原子切换 current。

与 Mac 侧 scripts/deploy-vps.sh 同一流程（见 docs/13-vps.md）：
  1. 构建：core wheel（python -m build）→ prepare:pyodide → vite build（web/dist），
     并拦截静态产物里的私有资料（private/、*.xls、*.xlsx、*.rar）。
  2. SSH 到 VPS，在 <root>/releases/ 下建唯一时间戳版本目录。
  3. 上传 web/dist（只传静态产物，不传源码）。
  4. 远端复检产物、规范化 644/755 权限、写 .release-ready，
     持 .deploy.lock 锁用临时软链 + mv -Tf 原子切换 current，保留最近 N 个就绪版本。
  5. 不需要 reload Nginx（root 指向 <root>/current）。

参数（默认读同名环境变量）：
  BOMKIT_VPS_HOST    VPS 地址，例如 163.7.4.151
  BOMKIT_VPS_USER    SSH 用户，例如 root
  BOMKIT_VPS_PORT    SSH 端口（必填）
  BOMKIT_VPS_KEY     私钥路径（可选；不填用 ssh 默认密钥 / agent）
  BOMKIT_VPS_ROOT    远端站点根，默认 /var/www/aistone.cv
  BOMKIT_VPS_KEEP    保留最近版本数，默认 3

示例：
  $env:BOMKIT_VPS_HOST='163.7.4.151'; $env:BOMKIT_VPS_USER='root'
  $env:BOMKIT_VPS_PORT='2222'; $env:BOMKIT_VPS_KEY="$HOME\.ssh\id_ed25519_vps"
  powershell -ExecutionPolicy Bypass -File scripts\deploy-vps.ps1
#>
param(
  [string]$VpsHost = $env:BOMKIT_VPS_HOST,
  [string]$VpsUser = $env:BOMKIT_VPS_USER,
  [string]$VpsPort = $env:BOMKIT_VPS_PORT,
  [string]$VpsKey = $env:BOMKIT_VPS_KEY,
  [string]$RemoteRoot = $(if ($env:BOMKIT_VPS_ROOT) { $env:BOMKIT_VPS_ROOT } else { '/var/www/aistone.cv' }),
  [int]$Keep = $(if ($env:BOMKIT_VPS_KEEP) { [int]$env:BOMKIT_VPS_KEEP } else { 3 }),
  [switch]$SkipBuild,
  [switch]$SkipNpmInstall,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$DistDir = Join-Path $RepoRoot 'web\dist'

function Fail([string]$Message) {
  Write-Host "错误: $Message" -ForegroundColor Red
  exit 1
}

function Invoke-Checked([string]$Label, [string]$Command, [string[]]$Arguments, [string]$WorkDir) {
  Write-Host "==> $Label"
  Push-Location $WorkDir
  try {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { Fail "$Label 失败（退出码 $LASTEXITCODE）" }
  } finally {
    Pop-Location
  }
}

# ── 1. 参数校验 ────────────────────────────────────────────────
if (-not $VpsHost) { Fail '缺少 BOMKIT_VPS_HOST（VPS 地址）' }
if (-not $VpsUser) { Fail '缺少 BOMKIT_VPS_USER（SSH 用户，例如 root）' }
if (-not $VpsPort) { Fail '缺少 BOMKIT_VPS_PORT（SSH 端口）' }
if ($VpsKey -and -not (Test-Path $VpsKey)) { Fail "找不到私钥文件: $VpsKey" }
if ($Keep -lt 1) { Fail 'BOMKIT_VPS_KEEP 必须 >= 1' }
if ($RemoteRoot -notmatch '^/[A-Za-z0-9._/-]+$' -or $RemoteRoot -match '\.\.') { Fail 'BOMKIT_VPS_ROOT 必须是绝对路径且不含 ..' }

$sshExe = (Get-Command ssh -ErrorAction SilentlyContinue).Source
$scpExe = (Get-Command scp -ErrorAction SilentlyContinue).Source
$tarExe = (Get-Command tar -ErrorAction SilentlyContinue).Source
if (-not $sshExe) { Fail '找不到 ssh（需要 Windows 自带的 OpenSSH 客户端）' }
if (-not $scpExe) { Fail '找不到 scp（需要 Windows 自带的 OpenSSH 客户端）' }
if (-not $tarExe) { Fail '找不到 tar（Windows 10 1803+ 自带）' }

# ── 2. 本地构建（与 cloudflare-build.sh 同样的顺序与私有产物拦截） ──
if (-not $SkipBuild) {
  Write-Host '==> 构建 bomcore wheel'
  Push-Location (Join-Path $RepoRoot 'core')
  try {
    & python -m build --wheel --no-isolation
    if ($LASTEXITCODE -ne 0) { Fail 'bomcore wheel 构建失败（core: python -m build --wheel --no-isolation）' }
  } finally {
    Pop-Location
  }
  if (-not $SkipNpmInstall) {
    Invoke-Checked '安装前端依赖（npm ci）' 'npm' @('--prefix', 'web', 'ci', '--include=dev') $RepoRoot
  }
  Invoke-Checked '准备 Pyodide 运行时与 wheel' 'node' @('scripts/prepare-pyodide.mjs') (Join-Path $RepoRoot 'web')
  Invoke-Checked '打包前端静态文件（vite build）' 'npm' @('run', 'build') (Join-Path $RepoRoot 'web')
}

# ── 3. 产物复检（与 cloudflare-build.sh 同一拦截规则） ──────────
if (-not (Test-Path (Join-Path $DistDir 'index.html'))) { Fail 'web/dist/index.html 不存在，请先构建（去掉 -SkipBuild）' }
if (-not (Test-Path (Join-Path $DistDir 'pyodide\bomcore-manifest.json'))) { Fail 'web/dist 缺少 pyodide/bomcore-manifest.json' }
if (-not (Test-Path (Join-Path $DistDir 'pyodide\pyodide.asm.wasm'))) { Fail 'web/dist 缺少 pyodide/pyodide.asm.wasm' }
$unsafe = Get-ChildItem -LiteralPath $DistDir -Recurse -File -Force |
  Where-Object {
    $_.FullName -match '\\private\\' -or $_.Extension -in @('.xls', '.xlsx', '.rar')
  }
if ($unsafe) { Fail '拒绝发布：静态产物中出现私有资料路径、表格或资料压缩包' }
$manifest = Get-Content (Join-Path $DistDir 'pyodide\bomcore-manifest.json') -Raw

# ── 4. 打包 ────────────────────────────────────────────────────
$stamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ')
$tarball = Join-Path $env:TEMP "bomkit-dist-$stamp.tgz"
Write-Host "==> 打包 web/dist -> $tarball"
& $tarExe -czf $tarball -C $DistDir .
if ($LASTEXITCODE -ne 0) { Fail '打包 web/dist 失败' }
$remoteTarball = "/tmp/bomkit-dist-$stamp.tgz"

# ── 5. 远端脚本（bash） ─────────────────────────────────────────
$remoteScript = @'
set -euo pipefail
ROOT="$1"; STAMP="$2"; KEEP="$3"; TARBALL="$4"
LOCK="$ROOT/.deploy.lock"
REL="$ROOT/releases/$STAMP"
mkdir -p "$ROOT/releases"
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "another deploy holds $LOCK; remove it manually only if no deploy is running" >&2
  exit 12
fi
cleanup() { if [ ! -f "$REL/.release-ready" ]; then rm -rf "$REL"; fi; rm -rf "$LOCK" "$TARBALL"; }
trap cleanup EXIT
mkdir -p "$REL"
tar -xzf "$TARBALL" -C "$REL"
test -f "$REL/index.html" || { echo "artifact missing index.html" >&2; exit 13; }
test -f "$REL/pyodide/bomcore-manifest.json" || { echo "artifact missing pyodide/bomcore-manifest.json" >&2; exit 13; }
test -f "$REL/pyodide/pyodide.asm.wasm" || { echo "artifact missing pyodide/pyodide.asm.wasm" >&2; exit 13; }
if find "$REL" -type l | grep -q .; then echo "artifact contains symlinks; refusing to publish" >&2; exit 13; fi
find "$REL" -type d -exec chmod 755 {} +
find "$REL" -type f -exec chmod 644 {} +
touch "$REL/.release-ready"
ln -sfn "releases/$STAMP" "$ROOT/current.next"
mv -Tf "$ROOT/current.next" "$ROOT/current"
cd "$ROOT/releases"
ls -1dt */ 2>/dev/null | sed 's#/$##' | while read -r d; do
  [ -f "$d/.release-ready" ] && echo "$d"
done | tail -n "+$((KEEP + 1))" | while read -r old; do rm -rf -- "$old"; done
echo "DEPLOY_OK $REL"
'@

$sshCommon = @('-p', $VpsPort, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new')
if ($VpsKey) { $sshCommon += @('-i', $VpsKey) }
$target = "$VpsUser@$VpsHost"

if ($DryRun) {
  Write-Host '（DryRun）将执行：'
  Write-Host "  scp $($sshCommon -join ' ') `"$tarball`" ${target}:$remoteTarball"
  Write-Host "  ssh $($sshCommon -join ' ') $target `"bash -s -- $RemoteRoot $stamp $Keep $remoteTarball`" < 远端脚本"
  Write-Host "  远端脚本：mkdir releases/$stamp → 解包复检 → chmod 644/755 → .release-ready → 原子切 current → 保留最近 $Keep 个"
  Write-Host "  manifest: $manifest"
  Remove-Item -LiteralPath $tarball -Force -ErrorAction SilentlyContinue
  exit 0
}

# ── 6. 上传并远端切换 ───────────────────────────────────────────
Write-Host "==> 上传产物到 ${target}:$remoteTarball"
& $scpExe @sshCommon $tarball "${target}:$remoteTarball"
if ($LASTEXITCODE -ne 0) { Fail 'scp 上传失败' }

Write-Host "==> 远端部署 releases/$stamp（原子切换 current，保留最近 $Keep 个）"
$oldEncoding = $OutputEncoding
$OutputEncoding = [System.Text.Encoding]::ASCII
try {
  $remoteScript | & $sshExe @sshCommon $target "bash -s -- $RemoteRoot $stamp $Keep $remoteTarball"
  if ($LASTEXITCODE -ne 0) { Fail "远端部署失败（退出码 $LASTEXITCODE）" }
} finally {
  $OutputEncoding = $oldEncoding
  Remove-Item -LiteralPath $tarball -Force -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host "发布完成: https://aistone.cv/ （版本 $stamp，已原子切换 current；不需要 reload Nginx）" -ForegroundColor Green
Write-Host '验收：curl -s https://aistone.cv/pyodide/bomcore-manifest.json 应返回上面的 manifest；首页 index-*.js 引用应变化。'
