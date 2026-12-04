from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from .base import Engine, Log, OMRError


class HomrEngine(Engine):
    """https://github.com/liebharc/homr — lokal, ONNX tabanlı (TrOMR + segmentasyon)."""

    name = "homr"

    def convert(self, image: Path, out_dir: Path, log: Log) -> Path:
        homr_bin = Path(sys.executable).with_name("homr")
        if not homr_bin.exists():
            raise OMRError(f"homr bulunamadı: {homr_bin} (omr/setup.sh çalıştır)")

        # homr çıktıyı görselin yanına yazar; kaynağı kirletmemek için geçici klasörde çalış.
        with tempfile.TemporaryDirectory(prefix="omr-") as tmp:
            work = Path(tmp) / image.name
            shutil.copy2(image, work)
            proc = subprocess.Popen(
                [str(homr_bin), str(work)],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            assert proc.stdout
            for line in proc.stdout:
                line = line.rstrip()
                # Token dökümü ve CoreML gürültüsü loga gerek yok
                if line.startswith("Writing XML") or "E5RT" in line:
                    continue
                if line:
                    log(line)
            if proc.wait() != 0:
                raise OMRError(f"homr hata kodu: {proc.returncode}")

            produced = work.with_suffix(".musicxml")
            if not produced.exists():
                raise OMRError("homr MusicXML üretmedi")
            out_dir.mkdir(parents=True, exist_ok=True)
            target = out_dir / "score.musicxml"
            shutil.copy2(produced, target)
            return target
