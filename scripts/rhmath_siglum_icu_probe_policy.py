"""Strict CI differential policy; baseline observations are not release approval."""
import re

FIXTURES = (
    "pdf-default", "xe-default", "xe-filename", "xe-family",
    "xe-primitive-tfm", "xe-primitive-otf-local", "xe-primitive-ttf-local",
)
REBUILT_FIXTURES = (*FIXTURES, "xe-ctexbook")
POSITIVE_CONTROLS = {"pdf-default", "xe-primitive-tfm"}
LOCAL_FONTS = {"xe-primitive-otf-local", "xe-primitive-ttf-local"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate_probe_report(report, mode):
    require(mode in ("control", "candidate", "rebuilt"), "Invalid probe mode")
    require(report.get("schema") == "rhmath-sdk-differential-v1", "Invalid report schema")
    runtime = report.get("runtimeIdentity", {})
    require(runtime.get("remoteReadback", {}).get("status") == "verified", "Unverified runtime identity")
    rows = report.get("fixtures", [])
    expected = REBUILT_FIXTURES if mode == "rebuilt" else FIXTURES
    require(len(rows) == len(expected) and {r.get("id") for r in rows} == set(expected), "Missing or duplicate fixtures")
    failures = []
    for row in rows:
        key = row["id"]
        state = row.get("finalState") or {}
        require(state.get("phase") == "done" and not row.get("probeError"), "Incomplete probe: " + key)
        outcome = state.get("outcome")
        require(state.get("id") == key and isinstance(outcome, dict)
                and type(row.get("success")) is bool and outcome.get("success") is row["success"]
                and isinstance(row.get("error"), str) and outcome.get("error") == row["error"],
                "Inconsistent compiler outcome: " + key)
        if key in LOCAL_FONTS:
            native = row.get("nativeControl") or {}
            sha = native.get("fontSha256")
            require(native.get("textVerified") is True and isinstance(sha, str) and len(sha) == 64
                    and all(c in "0123456789abcdef" for c in sha) and state.get("fontSha256") == sha,
                    "Missing or mismatched native font control: " + key)
        if row.get("success") is True:
            require(row.get("phase") == "compile" and not row.get("error")
                    and row.get("textVerified") is True and type(row.get("pdfBytes")) is int
                    and row["pdfBytes"] > 0, "Unverified PDF: " + key)
            if key == "xe-ctexbook":
                require(row.get("chineseTextVerified") is True, "Unverified Chinese PDF text: " + key)
                fixture = runtime.get("fandolFixture", {})
                require(fixture.get("source") == "native-texlive-fandol"
                        and isinstance(fixture.get("texLiveVersion"), str) and bool(fixture["texLiveVersion"].strip()),
                        "Missing native Fandol provenance")
                fonts = fixture.get("assets", {})
                require(set(fonts) == {"FandolSong-Regular.otf", "FandolSong-Bold.otf", "FandolHei-Regular.otf", "FandolHei-Bold.otf", "FandolKai-Regular.otf", "FandolFang-Regular.otf"}
                        and all(isinstance(v, dict) and type(v.get("bytes")) is int and 12 <= v["bytes"] <= 16*1024*1024
                                and isinstance(v.get("sha256"), str) and re.fullmatch(r"[0-9a-f]{64}", v["sha256"])
                                for v in fonts.values())
                        and state.get("fandolAssets") == fonts, "Missing or mismatched Fandol font evidence")
                native = row.get("nativeChineseControl") or {}
                require(native.get("textVerified") is True and native.get("chineseTextVerified") is True
                        and type(native.get("pdfBytes")) is int and native["pdfBytes"] > 0
                        and native.get("assets") == fonts, "Missing or mismatched native Chinese control")
            if key.startswith("xe-primitive-"):
                require(row.get("primitiveMilestones") == ["before-font", "after-font", "after-shipout"],
                        "Incomplete successful primitive milestones: " + key)
            continue
        # The original pinned binary and data-only variant are negative controls.
        # Only the observed exact font-init failure is admissible; no timeout,
        # missing artifact, crash, identity failure, or positive-control failure.
        errors = row.get("errors") or []
        require(mode != "rebuilt" and key not in POSITIVE_CONTROLS
                and row.get("success") is False and row.get("phase") == "compile"
                and isinstance(row.get("error"), str)
                and re.search(r"\bexit code 3(?:\)|$)", row["error"]) is not None
                and any("internal error; cannot read font names" in line for line in errors),
                "Unexpected compile failure: " + mode + "/" + key)
        failures.append(key)
    return {"mode": mode, "passed": len(rows) - len(failures),
            "observedPinnedFontFailures": sorted(failures), "releaseReady": False}
