"""VPS 发布脚本回归：只做静态检查（不联网、不发布），保护 Windows PowerShell 5.1 的关键约束。"""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PS1 = ROOT / "scripts" / "deploy-vps.ps1"
DOC = ROOT / "docs" / "13-vps.md"
NGINX = ROOT / "nginx-aistone.conf"


def _find_bash():
    """找一个能真正跑脚本的 bash（Windows 上 system32 的 WSL 占位 bash 不能用）。"""
    for name in ("bash", "bash.exe"):
        path = shutil.which(name)
        if path and "system32" not in path.lower():
            return path
    for candidate in (r"D:\Git\bin\bash.exe", r"D:\Git\usr\bin\bash.exe", "/bin/bash", "/usr/bin/bash"):
        if Path(candidate).exists():
            return candidate
    return None


class DeployVpsScriptTests(unittest.TestCase):
    def setUp(self):
        self.addCleanup(lambda: None)
        self.assertTrue(PS1.exists(), "缺少 scripts/deploy-vps.ps1")
        self.raw = PS1.read_bytes()

    def test_script_is_utf8_with_bom(self):
        """Windows PowerShell 5.1 会把无 BOM 的 .ps1 当 ANSI 读，中文会乱码并破坏 here-string。"""
        self.assertTrue(self.raw.startswith(b"\xef\xbb\xbf"), "deploy-vps.ps1 必须保存为 UTF-8 with BOM")

    def test_required_deploy_steps_present(self):
        text = self.raw.decode("utf-8-sig")
        for marker in (
            ".deploy.lock",
            ".release-ready",
            "mv -Tf",
            "releases/$STAMP",
            "pyodide/bomcore-manifest.json",
            "pyodide/pyodide.asm.wasm",
            "BOMKIT_VPS_HOST",
            "BOMKIT_VPS_PORT",
            "chmod 644",
            "chmod 755",
            "current.next",
        ):
            self.assertIn(marker, text, f"deploy-vps.ps1 缺少关键步骤: {marker}")

    def test_embedded_remote_script_is_valid_bash(self):
        bash = _find_bash()
        if not bash:
            self.skipTest("本机没有可用的 bash，跳过远端脚本语法检查")
        text = self.raw.decode("utf-8-sig")
        start = text.index("$remoteScript = @'") + len("$remoteScript = @'\n")
        end = text.index("\n'@", start)
        remote = text[start:end].replace("\r\n", "\n")
        with tempfile.TemporaryDirectory() as tmp:
            script = Path(tmp) / "remote.sh"
            script.write_text(remote, encoding="utf-8")
            result = subprocess.run([bash, "-n", str(script)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, f"远端 bash 脚本语法错误: {result.stderr}")

    def test_docs_and_nginx_sample_present(self):
        self.assertTrue(DOC.exists(), "缺少 docs/13-vps.md")
        self.assertTrue(NGINX.exists(), "缺少 nginx-aistone.conf")
        doc = DOC.read_text(encoding="utf-8")
        self.assertIn("/var/www/aistone.cv", doc)
        self.assertIn("deploy-vps.ps1", doc)
        conf = NGINX.read_text(encoding="utf-8")
        self.assertIn("root /var/www/aistone.cv/current;", conf)
        self.assertIn("application/wasm", conf)


if __name__ == "__main__":
    unittest.main()
