"""Experimental auxiliary warm-start policy. Never accept client-supplied seeds."""
import hashlib
import io
import re
import stat
import zipfile

LIMIT = 2 * 1024 * 1024
TOTAL = 8 * 1024 * 1024
COUNT = 256
SUFFIXES = (".aux", ".toc", ".lof", ".lot")
DIGEST = re.compile(r"[a-f0-9]{64}\Z")


def eligible_changes(before, after, main, engine):
    """Only content edits of existing .tex files, never structural changes."""
    if engine not in ("pdflatex", "xelatex", "lualatex") or main not in before:
        return False
    if before.keys() != after.keys():
        return False
    if any(not isinstance(x, str) or not DIGEST.fullmatch(x)
           for x in [*before.values(), *after.values()]):
        return False
    changed = [name for name in before if before[name] != after[name]]
    return bool(changed) and all(name.endswith(".tex") for name in changed)


def seed_from_result(auxiliary, source_paths, main):
    """Only generated aux for existing TeX inputs, and root main lists."""
    if not isinstance(auxiliary, bytes) or len(auxiliary) > 9 * 1024 * 1024:
        raise ValueError("Invalid seed archive")
    paths = set(source_paths)
    allowed = {name[:-4] + ".aux" for name in paths if name.endswith(".tex")}
    allowed.update(main[:-4] + suffix for suffix in SUFFIXES[1:])
    seed = {}
    total = 0
    with zipfile.ZipFile(io.BytesIO(auxiliary)) as archive:
        infos = archive.infolist()
        if len(infos) > COUNT:
            raise ValueError("Too many seed entries")
        seen = set()
        for info in infos:
            name = info.filename
            if name in seen:
                raise ValueError("Duplicate seed entry")
            seen.add(name)
            if name not in allowed:
                continue
            if (name in paths or info.orig_filename != name or info.flag_bits & 1
                    or stat.S_IFMT(info.external_attr >> 16) not in (0, stat.S_IFREG)
                    or not 0 <= info.file_size <= LIMIT
                    or total + info.file_size > TOTAL):
                raise ValueError("Invalid seed entry")
            data = archive.read(info)
            if len(data) != info.file_size:
                raise ValueError("Seed size mismatch")
            seed[name] = data
            total += len(data)
    return seed


def seed_fingerprint(seed):
    rows = [name.encode("utf-8").hex() + ":" + hashlib.sha256(data).hexdigest()
            for name, data in sorted(seed.items())]
    return hashlib.sha256(("\n".join(rows) + "\n").encode("ascii")).hexdigest()
