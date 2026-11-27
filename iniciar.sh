#!/bin/bash
set -e
cd "$(dirname "$0")"

echo ""
echo "===================================="
echo "          TRIVIA EN VIVO"
echo "===================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js no está instalado. Instálalo desde https://nodejs.org"
  read -r -p "Presiona Enter para cerrar..."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Instalando dependencias (solo la primera vez)..."
  npm install
fi

( sleep 2
  if [ -d "/Applications/Google Chrome.app" ]; then
    open -na "Google Chrome" --args --user-data-dir="$HOME/.trivia-chrome" --autoplay-policy=no-user-gesture-required --app=http://localhost:3000
  else
    open http://localhost:3000
  fi
  open http://localhost:3000/control.html
) &

echo "Pantalla: http://localhost:3000"
echo "Panel:    http://localhost:3000/control.html"
echo "TikTok:   desconectado (conecta desde el panel cuando quieras)"
echo "Para detener el servidor: Ctrl + C"
echo ""
node server.js
