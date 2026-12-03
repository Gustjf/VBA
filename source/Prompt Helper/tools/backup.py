#!/usr/bin/env python3
"""Save or restore a snapshot of everything you can edit. Use this in place of git.

    python tools/backup.py                    save a snapshot now
    python tools/backup.py "why I saved it"   save a snapshot with a note in its name
    python tools/backup.py --list             list the snapshots, newest first
    python tools/backup.py --restore NAME     put a snapshot back (it first saves the current state)

Snapshots are zip files in backups/, named "<VERSION> <date> <time> <note>.zip".
The note keeps only letters, digits, spaces, "_" and "-", and at most 40 characters, so restore by a short part
of the name, for example:  --restore "before the wording"   or the time:  --restore 084100

A snapshot holds: VERSION, README.md, AGENTS.md, src/, tools/, docs/, template/.
It leaves out what can be rebuilt or is itself a copy: the built HTML, releases/, backups/, dist/.

What restore does, exactly:
  - each file and folder that is in the snapshot replaces the one on disk, including files added inside it since;
  - anything the snapshot does not hold is left alone (a new top-level folder such as screenshots/, releases/);
  - nothing is removed until the whole snapshot has been unpacked and every old item has been moved aside,
    so a locked file (for example the template open in PowerPoint) stops the restore before any damage.
After a restore run tools/build.py. A release file of a version you abandoned stays in releases/: delete it by hand.

Needs only Python 3.8 or newer. No packages.
RULE: save a snapshot BEFORE you change any file, every session.
"""
import datetime
import re
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KEEP = ["VERSION", "README.md", "AGENTS.md", "src", "tools", "docs", "template"]
BACKUPS = ROOT / "backups"


def files():
    for name in KEEP:
        p = ROOT / name
        if p.is_file():
            yield p
        elif p.is_dir():
            for f in sorted(p.rglob("*")):
                if f.is_file() and "__pycache__" not in f.parts:
                    yield f


def snapshots():
    return sorted(BACKUPS.glob("*.zip"), key=lambda p: p.stat().st_mtime, reverse=True) if BACKUPS.exists() else []


def save(note=""):
    BACKUPS.mkdir(exist_ok=True)
    version = (ROOT / "VERSION").read_text(encoding="utf-8-sig").strip() or "no-version"
    stamp = datetime.datetime.now().strftime("%Y-%m-%d %H%M%S")
    note = re.sub(r"[^A-Za-z0-9 _-]", "", note).strip()[:40]
    base = "%s %s%s" % (version, stamp, " " + note if note else "")
    out, n = BACKUPS / (base + ".zip"), 1
    while out.exists():                                   # two snapshots in the same second never overwrite
        n += 1
        out = BACKUPS / ("%s (%d).zip" % (base, n))
    count = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files():
            z.write(f, f.relative_to(ROOT).as_posix())
            count += 1
    print("saved backups/%s (%d files, %d KB)" % (out.name, count, out.stat().st_size // 1024))
    return out


def listing():
    zips = snapshots()
    if not zips:
        print("no snapshots yet. Run: python tools/backup.py")
    for z in zips:
        print("%6d KB  %s" % (z.stat().st_size // 1024, z.name))
    extra = [p.name for p in BACKUPS.iterdir() if p.is_dir() and not p.name.startswith(".")] if BACKUPS.exists() else []
    if extra:
        print("also copied by hand (restore these by copying the folders back): " + ", ".join(sorted(extra)))


def find(name):
    name = name.strip()
    if not name:
        raise SystemExit("give part of a snapshot name. Run: python tools/backup.py --list")
    exact = BACKUPS / name
    if exact.is_file():
        return exact
    matches = [p for p in snapshots() if name.lower() in p.name.lower()]
    if len(matches) == 1:
        return matches[0]
    if not matches:
        raise SystemExit("no snapshot has %r in its name. Run: python tools/backup.py --list" % name)
    raise SystemExit("%r matches %d snapshots; add more of the name:\n  " % (name, len(matches)) + "\n  ".join(p.name for p in matches))


def restore(name):
    src = find(name)
    save("before restore")
    stamp = datetime.datetime.now().strftime("%Y%m%d%H%M%S%f")
    new, old = BACKUPS / (".restore-new-" + stamp), BACKUPS / (".restore-old-" + stamp)
    new.mkdir(); old.mkdir()
    with zipfile.ZipFile(src) as z:
        z.extractall(new)                                  # 1 unpack the whole snapshot first
    items = [p.name for p in new.iterdir() if p.name in KEEP]
    moved = []
    try:
        for item in items:                                 # 2 move the current items aside; a locked file fails here,
            if (ROOT / item).exists():                     #   before anything has been removed
                (ROOT / item).rename(old / item)
                moved.append(item)
    except OSError as e:
        for item in moved:
            (old / item).rename(ROOT / item)
        shutil.rmtree(new, ignore_errors=True); shutil.rmtree(old, ignore_errors=True)
        raise SystemExit("NOT restored, nothing was changed: %s is in use (%s). Close the program using it and try again." % (item, e))
    for item in items:                                     # 3 put the snapshot's items in place
        (new / item).rename(ROOT / item)
    shutil.rmtree(new, ignore_errors=True); shutil.rmtree(old, ignore_errors=True)
    print("restored %s (%s). Now run: python tools/build.py" % (src.name, ", ".join(sorted(items))))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["--list"]:
        listing()
    elif a[:1] == ["--restore"]:
        if len(a) != 2:
            raise SystemExit('usage: python tools/backup.py --restore "part of a snapshot name"')
        restore(a[1])
    elif a and a[0].startswith("--"):
        raise SystemExit("unknown option %s. Options: --list, --restore NAME" % a[0])
    else:
        save(" ".join(a))
