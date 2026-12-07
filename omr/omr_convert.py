#!/usr/bin/env python3
"""Görsel -> MusicXML.

Kullanım:
    omr/.venv/bin/python omr/omr_convert.py IMAGE --out-dir DIR [--engine homr]

İlerleme satırları stderr'e, sonuç tek satır JSON olarak stdout'a yazılır:
    {"ok": true, "musicxml": "/.../score.musicxml", "engine": "homr"}
    {"ok": false, "error": "..."}
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from engines import ENGINES, OMRError, msg  # noqa: E402


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("image", type=Path)
    p.add_argument("--out-dir", type=Path, required=True)
    p.add_argument("--engine", default="homr", choices=sorted(ENGINES))
    args = p.parse_args()

    def log(msg: str) -> None:
        print(msg, file=sys.stderr, flush=True)

    try:
        if not args.image.exists():
            raise OMRError(msg("image_missing", path=args.image))
        engine = ENGINES[args.engine]()
        log(msg("processing", engine=engine.name, name=args.image.name))
        out = engine.convert(args.image.resolve(), args.out_dir.resolve(), log)
        print(json.dumps({"ok": True, "musicxml": str(out), "engine": engine.name}), flush=True)
        return 0
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(e)}), flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main())
