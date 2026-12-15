"""Quarantine only the unused Microsoft Ubuntu 24.04 prod feed on CI runners."""
import os
from pathlib import Path
import re
import stat

TARGET = "https://packages.microsoft.com/ubuntu/24.04/prod"


def source_urls(path):
    text = "\n".join(line.split("#", 1)[0] for line in path.read_text().splitlines())
    if TARGET not in text:
        return []
    if path.suffix == ".list":
        urls = []
        for line in text.splitlines():
            if not line.strip():
                continue
            match = re.fullmatch(r"\s*deb(?:-src)?\s+(?:\[[^\]]+\]\s+)?(\S+)\s+.+", line)
            if not match:
                raise ValueError(f"Unsupported source entry: {path.name}")
            urls.append(match[1])
        return urls
    urls = []
    for stanza in re.split(r"\n\s*\n", text.strip()):
        if not stanza.strip():
            continue
        fields = re.findall(r"(?im)^URIs:[ \t]*([^\n]*(?:\n[ \t]+[^\n]*)*)", stanza)
        if len(fields) != 1 or not fields[0].split():
            raise ValueError(f"Unsupported deb822 source stanza: {path.name}")
        urls.extend(fields[0].split())
    return urls


def quarantine(root):
    root = Path(root)
    directory = root / "sources.list.d"
    if not directory.is_dir() or directory.is_symlink():
        raise ValueError("Unexpected APT sources directory")
    main = root / "sources.list"
    if main.exists() and TARGET in main.read_text():
        raise ValueError("Microsoft feed in shared sources.list; refusing to modify")
    moves = []
    for path in sorted(directory.iterdir()):
        if path.suffix not in (".list", ".sources"):
            continue
        urls = source_urls(path)
        if not urls:
            continue
        if not all(url.rstrip("/") == TARGET for url in urls):
            raise ValueError(f"Mixed or unexpected source URLs in {path.name}; refusing to modify")
        if not stat.S_ISREG(path.lstat().st_mode):
            raise ValueError(f"Not a regular source file: {path.name}")
        backup = path.with_name(path.name + ".disabled-rhmath")
        if backup.exists() or backup.is_symlink():
            raise ValueError(f"Backup already exists: {backup.name}")
        moves.append((path, backup))
    for path, backup in moves:
        path.rename(backup)
        print(f"Quarantined unused Microsoft feed: {path.name}", flush=True)
    return len(moves)


if __name__ == "__main__":
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("RUNNER_OS") != "Linux":
        raise SystemExit("This helper is restricted to GitHub Actions Linux runners")
    print(f"APT feed quarantine count: {quarantine('/etc/apt')}; signature checks unchanged")
