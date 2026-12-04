from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Callable

Log = Callable[[str], None]


class OMRError(RuntimeError):
    pass


class Engine(ABC):
    """Bir görseli MusicXML'e çeviren motor."""

    name: str = ""

    @abstractmethod
    def convert(self, image: Path, out_dir: Path, log: Log) -> Path:
        """`image`'i işler, üretilen .musicxml dosyasının yolunu döner."""
