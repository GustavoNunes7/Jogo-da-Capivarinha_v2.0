#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
PORT=5000
URL="http://127.0.0.1:${PORT}/"
VENV_PY=".venv/bin/python"
echo "====================================================="
echo "             JOGO DA CAPIVARINHA 2.0"
echo "====================================================="
echo
find_python() {
  for candidate in python3.12 python3.11 python3.10 python3 python; do
    if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import sys; raise SystemExit(0 if (3,10) <= sys.version_info[:2] < (3,14) else 1)' >/dev/null 2>&1; then
      command -v "$candidate"; return 0
    fi
  done
  return 1
}
if ! PYTHON="$(find_python)"; then
  echo "[ERRO] Python 3.10 a 3.13 nao encontrado."
  echo "Linux Mint/Ubuntu: sudo apt update && sudo apt install python3 python3-venv python3-pip"
  exit 1
fi
"$PYTHON" --version
[[ -f requirements.txt ]] || { echo "[ERRO] requirements.txt nao encontrado."; exit 1; }
if [[ ! -x "$VENV_PY" ]]; then
  echo "[*] Criando ambiente virtual..."
  "$PYTHON" -m venv .venv || { echo "[ERRO] Falha ao criar .venv. Instale python3-venv."; exit 1; }
fi
echo "[*] Instalando dependencias..."
"$VENV_PY" -m pip install --upgrade pip
"$VENV_PY" -m pip install -r requirements.txt
if command -v curl >/dev/null 2>&1 && curl -fsS "$URL" >/dev/null 2>&1; then
  echo "[INFO] Jogo ja esta ativo em $URL"
  command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL" >/dev/null 2>&1 &
  exit 0
fi
if command -v ss >/dev/null 2>&1 && ss -ltn | grep -qE ":${PORT}[[:space:]]"; then
  echo "[ERRO] Porta ${PORT} ocupada por outro processo."; exit 1
fi
SERVER_CMD="cd $(printf '%q' "$PWD") && exec $(printf '%q' "$VENV_PY") app.py"
echo "[*] Iniciando servidor em outro terminal..."
if command -v xfce4-terminal >/dev/null 2>&1; then
  xfce4-terminal --title="Capivarinha - Servidor" --command="bash -lc $(printf '%q' "$SERVER_CMD")" >/dev/null 2>&1 &
elif command -v gnome-terminal >/dev/null 2>&1; then
  gnome-terminal --title="Capivarinha - Servidor" -- bash -lc "$SERVER_CMD" &
elif command -v konsole >/dev/null 2>&1; then
  konsole --new-tab -p tabtitle="Capivarinha - Servidor" -e bash -lc "$SERVER_CMD" &
elif command -v x-terminal-emulator >/dev/null 2>&1; then
  x-terminal-emulator -T "Capivarinha - Servidor" -e bash -lc "$SERVER_CMD" &
else
  echo "[ERRO] Nenhum terminal grafico encontrado."; exit 1
fi
echo "[*] Aguardando servidor..."
for _ in {1..40}; do
  if command -v curl >/dev/null 2>&1 && curl -fsS "$URL" >/dev/null 2>&1; then
    command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL" >/dev/null 2>&1 &
    echo "[OK] Jogo iniciado em $URL"; exit 0
  fi
  sleep 1
done
echo "[ERRO] Servidor nao respondeu. Consulte a janela do servidor."
exit 1
