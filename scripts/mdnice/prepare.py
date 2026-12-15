#!/usr/bin/env python3
"""GPL-3.0-only modifications to the separately distributed Markdown Nice app."""
# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import subprocess
import sys

ROOT = Path(sys.argv[1]).resolve()
PIN = "6525a5aba371209c2840593e8f537b4a69137a4b"
assert subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", "HEAD"], text=True).strip() == PIN
def replace(path, old, new):
    p = ROOT / path
    data = p.read_text(encoding="utf-8")
    if data.count(old) != 1:
        raise RuntimeError("Unexpected upstream source: " + path)
    p.write_text(data.replace(old, new), encoding="utf-8")

# Do not register the legacy offline cache or direct users' files to a third party.
replace("src/index.js", "serviceWorker.register();", "serviceWorker.unregister();")
for old, new in [
    ('url: "https://imgkr.com/api/files/upload"', 'url: ""'),
    ('name: "图壳"', 'name: ""'),
    ("isAliyunOpen: true", "isAliyunOpen: false"),
    ("isGiteeOpen: true", "isGiteeOpen: false"),
    ("isGitHubOpen: true", "isGitHubOpen: false"),
    ('defaultTitle="Markdown Nice"', 'defaultTitle="RHMath · Markdown 排版（Markdown Nice 开源版）"'),
]:
    replace("src/index.js", old, new)
# Imported Markdown is untrusted: disable direct raw HTML parsing.
replace("src/utils/helper.js", "  html: true,", "  html: false,")
# Do not crash before MathJax has initialized; a subsequent render will retry.
replace("src/utils/helper.js", "  window.MathJax.texReset();", '  if (!window.MathJax || typeof window.MathJax.typesetPromise !== "function" || typeof window.MathJax.texReset !== "function" || typeof window.MathJax.typesetClear !== "function") return;\n  window.MathJax.texReset();')
# Prevent stale refs and divide-by-zero in scroll synchronization.
replace("src/App.js", '  getInstance = (instance) => {\n    instance.editor.on', '  getInstance = (instance) => {\n    if (!instance || !instance.editor) return;\n    instance.editor.on')
replace("src/App.js", '      const cmData = markdownEditor.getScrollInfo();', '      if (!markdownEditor || !this.previewWrap || !this.previewContainer) return;\n      const cmData = markdownEditor.getScrollInfo();')
replace("src/App.js", '      this.scale = (this.previewWrap.offsetHeight - this.previewContainer.offsetHeight + 55) / editorScrollHeight;', '      const previewHeight = this.previewWrap.offsetHeight - this.previewContainer.offsetHeight + 55;\n      if (editorScrollHeight <= 0 || previewHeight <= 0) return;\n      this.scale = previewHeight / editorScrollHeight;')
# Keep existing saved drafts, but initialize a clean first-run document without remote images.
replace("src/store/content.js", 'window.localStorage.setItem(CONTENT, TEMPLATE.content);', 'window.localStorage.setItem(CONTENT, "# Markdown 排版\\n\\n在这里开始写作。");')
print("Applied fixed-source patches; browser and security validation still required.")
