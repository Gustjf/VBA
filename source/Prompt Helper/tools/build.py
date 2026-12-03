#!/usr/bin/env python3
"""Build the one-file app.

    python tools/build.py

Reads   VERSION, src/app.html, src/variants.json, src/assets/* (and src/assets/filetypes/*), template/variants/*.pptx
Writes  Doosan-Bobcat-Prompt-Helper.html          (the file people open)
        releases/Prompt Helper - <VERSION>.html   (a kept copy of this version)

Needs only Python 3.8 or newer. No packages.
src/app.html holds placeholders such as {{TEMPLATE_B64}}; this script fills them.
"""
import base64
import hashlib
import json
import re
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
THUMBS = (1, 4, 5, 10, 11)          # the sample-slide pictures the job cards show
FILETYPES = ("pptx", "docx", "xlsx", "pdf", "photo", "email")      # Microsoft's file-type icons beside "Have these ready"


def b64(rel):
    return base64.b64encode((ROOT / rel).read_bytes()).decode()


def pack_templates():
    """template/variants/*.pptx for the app: every different file inside them once (still compressed), and for each template
    the list of its files as [name, place in the pool, method, checksum, size]. The app writes a .pptx from these."""
    pool, place, files = [], {}, {}
    found = sorted((ROOT / "template" / "variants").glob("*.pptx"))
    if not found:
        raise SystemExit("template/variants/ is empty: run python tools/make_variants.py first")
    for f in found:
        raw, entries = f.read_bytes(), []
        with zipfile.ZipFile(f) as z:
            for i in z.infolist():
                if i.flag_bits & 8 or not i.filename.isascii():
                    raise SystemExit("%s: the entry %s is written in a way the app cannot copy" % (f.name, i.filename))
                name_len, extra_len = struct.unpack("<HH", raw[i.header_offset + 26:i.header_offset + 30])
                start = i.header_offset + 30 + name_len + extra_len
                data = raw[start:start + i.compress_size]
                key = hashlib.sha1(bytes([i.compress_type]) + data).hexdigest()
                if key not in place:
                    place[key] = len(pool); pool.append(base64.b64encode(data).decode())
                entries.append([i.filename, place[key], i.compress_type, i.CRC, i.file_size])
        files[f.stem] = entries
    return json.dumps({"pool": pool, "files": files}, separators=(",", ":"))


def variants():
    spec = json.loads((ROOT / "src" / "variants.json").read_text(encoding="utf-8"))
    spec.pop("_about", None)
    return json.dumps(spec, separators=(",", ":"))


def read_version():
    version = (ROOT / "VERSION").read_text(encoding="utf-8-sig").strip()      # utf-8-sig drops the mark Notepad adds
    if not re.fullmatch(r"V\d+(\.\d+)+", version):
        raise SystemExit("the VERSION file must hold one line like V0.993, but holds %r" % version)
    return version


def render():
    """Return (version, html): the finished page as text. tools/test.py uses this to check the file on disk is current."""
    version = read_version()
    html = (ROOT / "src" / "app.html").read_text(encoding="utf-8")
    parts = {
        "{{VERSION}}": version,
        "{{DOOSAN_SMALL}}": "data:image/png;base64," + b64("src/assets/doosan_logo_small.png"),
        "{{BOBCAT_SMALL}}": "data:image/png;base64," + b64("src/assets/bobcat_logo_small.png"),
        "{{TEMPLATES}}": pack_templates(),
        "{{VARIANTS}}": variants(),
        "{{COPILOT}}": "data:image/png;base64," + b64("src/assets/copilot_logo.png"),
    }
    for kind in FILETYPES:
        parts["{{FT_%s}}" % kind.upper()] = "data:image/svg+xml;base64," + b64("src/assets/filetypes/%s.svg" % kind)
    for n in THUMBS:
        parts["{{THUMB%d}}" % n] = "data:image/webp;base64," + b64("src/assets/thumb%d.webp" % n)
    for key, val in parts.items():
        if key not in html:
            raise SystemExit("src/app.html is missing the placeholder " + key)
        html = html.replace(key, val)
    if "{{" in html:
        raise SystemExit("src/app.html still has an unfilled {{placeholder}}")
    return version, html


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as f:      # the same bytes on Windows and Linux
        f.write(text)


def main():
    version, html = render()
    out = ROOT / "Doosan-Bobcat-Prompt-Helper.html"
    write(out, html)
    rel = ROOT / "releases"
    rel.mkdir(exist_ok=True)
    copy = rel / ("Prompt Helper - %s.html" % version)
    replaced = copy.exists()
    write(copy, html)
    print("built %s (%s, %d KB) and %s releases/%s" % (out.name, version, len(html.encode("utf-8")) // 1024, "replaced" if replaced else "added", copy.name))


if __name__ == "__main__":
    main()
