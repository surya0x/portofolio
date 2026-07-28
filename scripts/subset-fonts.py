"""
Subset the Geist variable fonts down to what this site actually renders.

The shipped variable woff2 files are ~68 KB each because they carry the full
Latin-Extended + symbol coverage. This page needs Latin plus a short list of
punctuation and symbols, which cuts them to roughly a third.

The wght axis is preserved (no --instance), so one file still serves every
weight the design uses.

    python scripts/subset-fonts.py

Re-run only if the `geist` dependency is upgraded or new glyphs appear in
src/data/site.ts.
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "node_modules" / "geist" / "dist" / "fonts"
OUT = ROOT / "public" / "fonts"

# Latin basic + Latin-1 + the punctuation/symbols used in src/data/site.ts:
#   —  ·  ×  →  ⇄  ✓  ✦  ©  ✕
UNICODES = ",".join([
    "U+0020-007E",   # ASCII
    "U+00A0-00FF",   # Latin-1 supplement (includes · × ©)
    "U+0131",        # dotless i
    "U+0152-0153",   # OE oe
    "U+02BB-02BC",
    "U+2000-206F",   # general punctuation (– — ' ' " " … ‹ ›)
    "U+20AC",        # €
    "U+2122",        # ™
    "U+2190-21FF",   # arrows (→ ⇄ ⇅)
    "U+2212",        # minus
    "U+2022",        # bullet
    "U+25CF",        # ●
    "U+2713-2714",   # ✓ ✔
    "U+2726-2727",   # ✦ ✧
])

SERIF = (
    ROOT / "node_modules" / "@fontsource" / "instrument-serif" / "files"
    / "instrument-serif-latin-400-normal.woff2"
)

# Geist Sans is deliberately absent: it is Vercel's typeface and reads as
# "developer tool company" on sight. Display work goes to Instrument Serif,
# everything else to Geist Mono.
FONTS = [
    (SRC / "geist-mono" / "GeistMono-Variable.ttf", OUT / "geist-mono.woff2"),
    (SERIF, OUT / "instrument-serif.woff2"),
]


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    failed = False

    for src, dest in FONTS:
        if not src.exists():
            print(f"  MISSING  {src}", file=sys.stderr)
            failed = True
            continue

        subprocess.run(
            [
                sys.executable, "-m", "fontTools.subset", str(src),
                f"--output-file={dest}",
                "--flavor=woff2",
                f"--unicodes={UNICODES}",
                "--layout-features=kern,liga,calt,tnum,frac",
                "--no-hinting",
                "--desubroutinize",
                "--name-IDs=1,2,3,4,5,6",
            ],
            check=True,
        )

        before = src.with_suffix(".woff2")
        before_kb = before.stat().st_size / 1024 if before.exists() else 0
        print(f"  {dest.name:18s} {before_kb:6.1f} KB -> {dest.stat().st_size / 1024:5.1f} KB")

    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
