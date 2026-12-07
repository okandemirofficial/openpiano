"""OMR motorları. Yeni motor eklemek için: Engine alt sınıfı yaz, ENGINES'e kaydet."""
from .base import Engine, OMRError, msg
from .homr_engine import HomrEngine

ENGINES: dict[str, type[Engine]] = {
    HomrEngine.name: HomrEngine,
}

__all__ = ["Engine", "OMRError", "ENGINES", "msg"]
