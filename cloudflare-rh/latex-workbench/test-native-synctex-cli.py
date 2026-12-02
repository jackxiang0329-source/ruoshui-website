"""Trusted fixed-fixture acceptance for the native SyncTeX CLI.

Not an HTTP endpoint, not a parser for untrusted project output. Run in a
disposable offline container. No claims about browser coordinates or columns.
"""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile

ENGINES = ("pdflatex", "xelatex", "lualatex")
MAIN = r"""\documentclass{article}
\begin{document}
\input{chapters/one}
\newpage
\input{chapters/two}
\end{document}
"""
CASES = (("one", 1, "First"), ("two", 2, "Second"))


def run(args, cwd, timeout=90):
    p = subprocess.run(args, cwd=cwd, stdout=subprocess.PIPE,
                       stderr=subprocess.STDOUT, timeout=timeout, check=True)
    return p.stdout.decode("utf-8", "strict")


def blocks(raw):
    results = []
    current = None
    for line in raw.splitlines():
        if line == "SyncTeX result begin":
            if current is not None:
                raise ValueError("Nested SyncTeX result")
            current = {}
        elif line == "SyncTeX result end":
            if current is None:
                raise ValueError("Unexpected SyncTeX result end")
            results.append(current)
            current = None
        elif current is not None and ":" in line:
            key, value = line.split(":", 1)
            # Some CLI versions emit several matches within a result block.
            if key in ("Page", "Input") and key in current:
                results.append(current)
                current = {}
            current[key] = value
    if current is not None or not results:
        raise ValueError("Missing or incomplete SyncTeX result")
    return results


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def check_engine(engine, root, require_2026):
    cwd = root / engine
    cwd.mkdir()
    (cwd / "chapters").mkdir()
    (cwd / "main.tex").write_text(MAIN, encoding="utf-8")
    for name, _, label in CASES:
        (cwd / "chapters" / (name + ".tex")).write_text(
            label + " chapter.\n\\par\n" + label + " unique marker.\n",
            encoding="utf-8")
    banner = run([engine, "--version"], cwd).splitlines()[0]
    if require_2026:
        require("TeX Live 2026" in banner, "Wrong TeX Live release: " + banner)
    run([engine, "-no-shell-escape", "-interaction=nonstopmode",
         "-halt-on-error", "-recorder", "-synctex=1", "main.tex"], cwd)
    require((cwd / "main.pdf").read_bytes().startswith(b"%PDF-"), "Missing PDF")
    require((cwd / "main.synctex.gz").is_file(), "Missing SyncTeX")
    rows = []
    for name, page, _ in CASES:
        relative = "chapters/" + name + ".tex"
        forward = blocks(run(["synctex", "view", "-i",
                              "3:1:" + relative, "-o", "main.pdf"], cwd))
        matched = False
        for row in forward:
            if int(row.get("Page", "0")) != page:
                continue
            x, y = float(row["x"]), float(row["y"])
            require(math.isfinite(x) and math.isfinite(y) and x >= 0 and y >= 0,
                    "Invalid page coordinates")
            backward = blocks(run(["synctex", "edit", "-o",
                                   f"{page}:{x}:{y}:main.pdf"], cwd))
            for hit in backward:
                if not hit.get("Input"):
                    continue
                source = (cwd / hit["Input"]).resolve()
                if source == (cwd / relative).resolve() and int(hit["Line"]) == 3:
                    rows.append({"source": relative, "line": 3, "page": page,
                                 "x": x, "y": y, "reverseLine": int(hit["Line"]),
                                 "reverseColumn": int(hit.get("Column", "-1"))})
                    matched = True
                    break
            if matched:
                break
        require(matched, f"{engine}: no exact source-line round trip for {relative}")
    return {"engine": engine, "banner": banner, "matches": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--require-2026", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="rhmath-synctex-") as temp:
        root = Path(temp)
        results = [check_engine(engine, root, args.require_2026) for engine in ENGINES]
    print(json.dumps({"schema": 1, "mode": "fixed-fixture-native-cli",
                      "required2026": args.require_2026, "engines": results},
                     indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
