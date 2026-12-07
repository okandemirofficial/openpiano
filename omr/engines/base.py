from __future__ import annotations

import os
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Callable

Log = Callable[[str], None]


class OMRError(RuntimeError):
    pass


# Kullanıcıya görünen metinler (uygulamanın içe aktarma sayfasında gösterilir).
# Dil: Swift'in geçirdiği PT_LANG ("en" | "tr"), yoksa İngilizce.
MESSAGES = {
    "en": {
        "image_missing": "Image not found: {path}",
        "processing": "[{engine}] processing {name}…",
        "homr_missing": "homr not found: {path} (run omr/setup.sh)",
        "homr_exit": "homr exit code: {code}",
        "homr_no_xml": "homr did not produce MusicXML",
    },
    "tr": {
        "image_missing": "Görsel yok: {path}",
        "processing": "[{engine}] {name} işleniyor…",
        "homr_missing": "homr bulunamadı: {path} (omr/setup.sh çalıştır)",
        "homr_exit": "homr hata kodu: {code}",
        "homr_no_xml": "homr MusicXML üretmedi",
    },
}


def msg(key: str, **kw: object) -> str:
    lang = "tr" if os.environ.get("PT_LANG", "").lower().startswith("tr") else "en"
    return MESSAGES[lang][key].format(**kw)


class Engine(ABC):
    """Bir görseli MusicXML'e çeviren motor."""

    name: str = ""

    @abstractmethod
    def convert(self, image: Path, out_dir: Path, log: Log) -> Path:
        """`image`'i işler, üretilen .musicxml dosyasının yolunu döner."""
