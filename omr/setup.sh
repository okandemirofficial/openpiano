#!/usr/bin/env bash
# OMR ortamını kurar: omr/.venv (Python 3.12) + homr modelleri.
set -euo pipefail
cd "$(dirname "$0")"
command -v uv >/dev/null || { echo "uv gerekli: brew install uv"; exit 1; }
[ -d .venv ] || uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/homr --init   # modelleri indirir (ilk seferde)
echo "OMR hazır."
