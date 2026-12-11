#!/usr/bin/env python3
"""Explicit local handoff to the official GameAnything CLI; never builds or sends a prompt."""
import argparse
import hashlib
import datetime
import json
import pathlib
import shutil
import subprocess
import sys

SCHEMA = "ruoshui-gameanything-handoff/1"
GAMES = frozenset("stardew minecraft cities_skylines slay_the_spire overcooked2 sims4 valheim terraria civ6 ksp nms".split())
KINDS = frozenset("memory adaptation feature gameplay".split())
LIMIT = 65536

def validate(data):
    if type(data) is not dict or set(data) != {"schema", "title", "kind", "game", "mode", "goal"} or data["schema"] != SCHEMA:
        raise ValueError("交接清单格式错误")
    if any(type(data[k]) is not str for k in data):
        raise ValueError("交接字段必须为字符串")
    if data["game"] not in GAMES or data["kind"] not in KINDS or data["mode"] not in ("native", "lab"):
        raise ValueError("游戏、模式或类型无效")
    if data["mode"] == "lab" and data["game"] in ("sims4", "nms"):
        raise ValueError("此游戏仅提供本机模式交接")
    title, goal = data["title"], data["goal"]
    if not title.strip() or len(title) > 100 or any(ord(c) < 32 or ord(c) == 127 for c in title) or not goal.strip() or len(goal) > 4000 or "\0" in goal:
        raise ValueError("项目名称或需求无效")
    return {**data, "title": title.strip(), "goal": goal.strip()}

def read_manifest_with_digest(path):
    with pathlib.Path(path).open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("清单超过64 KiB")
    return validate(json.loads(raw.decode("utf-8"))), hashlib.sha256(raw).hexdigest()

def read_manifest(path):
    return read_manifest_with_digest(path)[0]

def make_receipt(data, digest, status, returncode):
    return {"schema": "ruoshui-gameanything-receipt/1", "manifest_sha256": digest,
            "game": data["game"], "kind": data["kind"], "mode": data["mode"],
            "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "status": status, "returncode": returncode}

def execute(executable, data, digest, receipt_path=None):
    # Exclusive creation prevents overwriting existing files. An interrupted run may leave an empty receipt.
    stream = pathlib.Path(receipt_path).open("x", encoding="utf-8") if receipt_path else None
    status, code = "unknown", None
    try:
        result = subprocess.run(command(executable, data), shell=False, check=False, timeout=60)
        code = result.returncode
        status = "cli_exit_zero" if code == 0 else "cli_exit_nonzero"
        return code
    finally:
        if stream:
            try:
                json.dump(make_receipt(data, digest, status, code), stream, ensure_ascii=False)
                stream.write("\n")
            finally:
                stream.close()

def command(executable, data):
    p = validate(data)
    return [executable, "project", "new", "--title=" + p["title"], "--kind=" + p["kind"], "--game=" + p["game"], "--mode=" + p["mode"], "--lang=zh"]

def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", help="百宝箱导出的 gameanything-handoff.json")
    parser.add_argument("--create", action="store_true", help="明确确认后调用本机 CLI 创建空工程；默认只检查")
    parser.add_argument("--receipt", help="可选：新建本地执行回执 JSON，不覆盖旧文件")
    args = parser.parse_args(argv)
    if args.receipt and not args.create:
        parser.error("--receipt 只能与 --create 一起使用")
    try:
        data, digest = read_manifest_with_digest(args.manifest)
        print("项目：", data["title"], "目标：", data["game"], "位置：", data["mode"])
        print("仅检查清单，不会发送需求、素材或凭据。")
        if not args.create:
            print("如需创建空工程，请在核对本机正版游戏及上游依赖后使用 --create。")
            return 0
        executable = shutil.which("gameanything")
        if not executable:
            raise ValueError("未安装上游 gameanything CLI，请先阅读官方安装说明")
        if sys.platform == "win32" and pathlib.Path(executable).suffix.lower() != ".exe":
            raise ValueError("Windows 仅允许直接执行 .exe 启动器，不执行批处理脚本")
        if input("确认仅创建空工程（输入 CREATE）：") != "CREATE":
            print("已取消，未执行 CLI。")
            return 0
        code = execute(executable, data, digest, args.receipt)
        if code:
            print("上游 CLI 未成功；请先检查输出，勿盲目重复创建。", file=sys.stderr)
            return 1
        if args.receipt:
            print("已写入本地回执（仅记录 CLI 退出状态，非构建证明）。")
        print("空工程创建命令已成功退出。运行 gameanything project list / gameanything ui 查找工程。")
        print("请自行将任务书交给本机 agent；创建不等于安装、构建、试玩或发布。")
        return 0
    except (OSError, ValueError, EOFError, subprocess.SubprocessError) as error:
        print("未完成：", type(error).__name__, str(error), file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
