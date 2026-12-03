"""Narrow, administrator-only same-workspace experiment, never client cache intake."""
import hashlib
import os
from pathlib import Path
import re
import stat

from native_seed import eligible_changes

MAX_TREE = 256 * 1024 * 1024
MAX_FILE = 64 * 1024 * 1024
MAX_ENTRIES = 4096
SOURCE = re.compile(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*\.tex\Z")


def permitted_sources(paths):
    return bool(paths) and all(
        isinstance(name, str) and len(name) <= 512 and SOURCE.fullmatch(name)
        and len(name.split("/")) <= 20
        and not name.startswith("texmf/")
        and all(part not in (".", "..") and not part.endswith(".") and len(part) <= 240
                for part in name.split("/")) for name in paths)


def inspect_tree(project, originals, main, *, require_state):
    """Reject links, unexpected output paths and changed source bytes before reuse."""
    if not stat.S_ISDIR(project.lstat().st_mode):
        raise ValueError("Invalid persistent workspace")
    allowed = set(originals)
    if require_state:
        allowed.update(name[:-4] + ".aux" for name in originals)
        allowed.update(main[:-4] + suffix for suffix in (
            ".log", ".pdf", ".xdv", ".fls", ".fdb_latexmk", ".synctex.gz",
            ".toc", ".lof", ".lot", ".out"))
    dirs_allowed = {str(parent) for name in allowed for parent in Path(name).parents}
    files, total, count = {}, 0, 0
    for directory, dirs, names in os.walk(project, followlinks=False):
        for name in [*dirs, *names]:
            path = Path(directory) / name
            relative = path.relative_to(project).as_posix()
            info = path.lstat()
            count += 1
            if count > MAX_ENTRIES:
                raise ValueError("Persistent workspace entry limit exceeded")
            if stat.S_ISDIR(info.st_mode):
                if relative not in dirs_allowed:
                    raise ValueError("Unexpected persistent directory")
                continue
            if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or relative not in allowed
                    or info.st_size > MAX_FILE):
                raise ValueError("Unexpected persistent file or link")
            total += info.st_size
            if total > MAX_TREE:
                raise ValueError("Persistent workspace byte limit exceeded")
            if relative in originals or relative == main[:-4] + ".fdb_latexmk":
                with path.open("rb") as stream:
                    files[relative] = hashlib.file_digest(stream, "sha256").hexdigest()
            else:
                files[relative] = None
    if not set(originals) <= set(files):
        raise ValueError("Persistent workspace lost original inputs")
    if require_state and not {main[:-4] + suffix for suffix in (".pdf", ".aux", ".fls", ".fdb_latexmk")} <= set(files):
        raise ValueError("Persistent workspace lacks generated build state")
    return files


def resume_sources(project, staged, before, main, engine):
    """Replace only changed existing TeX inputs after full admission checks.

    The project and staged directory are created by this same administrator
    experiment inside the existing isolated container. No imported state.
    """
    if not permitted_sources(before) or main not in before:
        raise ValueError("Persistent experiment accepts only ASCII TeX sources")
    staged_hashes = inspect_tree(staged, before, main, require_state=False)
    if not eligible_changes(before, staged_hashes, main, engine):
        raise ValueError("Ineligible persistent source change")
    existing = inspect_tree(project, before, main, require_state=True)
    if any(existing[name] != before[name] for name in before):
        raise ValueError("Baseline compiler modified original sources")
    changed = sorted(name for name in before if before[name] != staged_hashes[name])
    # Staging resides in the same disposable work filesystem. Never copy a
    # generated file from the incoming archive or overwrite a generated output.
    for name in changed:
        os.replace(staged / name, project / name)
    final = inspect_tree(project, before, main, require_state=True)
    if any(final[name] != staged_hashes[name] for name in before):
        raise ValueError("Persistent source replacement mismatch")
    return {"schema": 1, "changed": changed,
            "baselineDatabaseSha256": existing[main[:-4] + ".fdb_latexmk"]}
