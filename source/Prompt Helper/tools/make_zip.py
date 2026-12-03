#!/usr/bin/env python3
"""Make one zip of the project to hand to another AI or person.

    python tools/make_zip.py          the working set: everything needed to understand, build and change the app
    python tools/make_zip.py --all    the same plus every old release and every snapshot

Writes dist/Prompt Helper <VERSION> project.zip (or "... full archive.zip" with --all).
The default zip leaves out releases/ (old built versions) and backups/; the current built app is included.
Inside the zip everything sits in one folder named "Prompt Helper".

Needs only Python 3.8 or newer. No packages.
Not for colleagues who only use the app: give them Doosan-Bobcat-Prompt-Helper.html alone. They need no zip.
"""
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALWAYS = ["README.md", "AGENTS.md", "VERSION", "Doosan-Bobcat-Prompt-Helper.html", "src", "tools", "docs", "template"]


def collect(everything):
    names = ALWAYS + (["releases", "backups"] if everything else [])
    for name in names:
        p = ROOT / name
        if p.is_file():
            yield p
        elif p.is_dir():
            for f in sorted(p.rglob("*")):
                if f.is_file() and "__pycache__" not in f.parts:
                    yield f


def main():
    args = sys.argv[1:]
    if [x for x in args if x != "--all"]:
        raise SystemExit("unknown option %s. The only option is --all" % " ".join(x for x in args if x != "--all"))
    everything = "--all" in args
    version = (ROOT / "VERSION").read_text(encoding="utf-8-sig").strip()
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    out = dist / ("Prompt Helper %s %s.zip" % (version, "full archive" if everything else "project"))
    n = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in collect(everything):
            z.write(f, "Prompt Helper/" + f.relative_to(ROOT).as_posix())
            n += 1
    print("wrote dist/%s (%d files, %d KB)" % (out.name, n, out.stat().st_size // 1024))


if __name__ == "__main__":
    main()
