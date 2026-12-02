#!/bin/bash
# =====================================================================
#  Dashboard Monitoring Operasional Peralatan — Stamet Djalaluddin
#  Menjalankan dashboard + membuat LINK PUBLIK (https) lewat Cloudflare
#  sehingga bisa dibuka dari HP/laptop di jaringan mana pun.
#
#  Cara pakai (Terminal):   cd ~/Documents/monitoring
#                           bash online-mac.command
#  Berhenti:                tekan Ctrl + C
# =====================================================================
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-3000}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum terpasang. Unduh versi LTS di https://nodejs.org lalu jalankan lagi."
  exit 1
fi

if ! command -v cloudflared >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    echo "Memasang cloudflared (sekali saja)..."
    brew install cloudflared || exit 1
  else
    echo "cloudflared belum terpasang."
    echo "1) Pasang Homebrew: buka https://brew.sh lalu ikuti perintah di sana"
    echo "2) Jalankan: brew install cloudflared"
    echo "3) Jalankan lagi file ini"
    exit 1
  fi
fi

SERVER_PID=""
if lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Server dashboard sudah berjalan di port $PORT — memakai server itu."
else
  echo "Menjalankan server dashboard di port $PORT..."
  PORT="$PORT" node server.js &
  SERVER_PID=$!
  sleep 1.5
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then echo "Server gagal berjalan. Periksa pesan di atas."; exit 1; fi
fi

stop() {
  echo
  echo "Menghentikan link publik dan server..."
  [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null
  [ -n "$CAF_PID" ] && kill "$CAF_PID" 2>/dev/null
  exit 0
}
trap stop INT TERM

# Cegah MacBook tidur selama link aktif
caffeinate -dimsu &
CAF_PID=$!

echo "Membuat link publik (tunggu beberapa detik)..."
LOG="$(mktemp "${TMPDIR:-/tmp}/stamet-tunnel.XXXXXX")"
cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT" >"$LOG" 2>&1 &
TUN_PID=$!

URL=""
for _ in $(seq 1 60); do
  URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | head -1)"
  [ -n "$URL" ] && break
  if ! kill -0 "$TUN_PID" 2>/dev/null; then break; fi
  sleep 1
done

if [ -z "$URL" ]; then
  echo "Link gagal dibuat. Pesan dari cloudflared:"
  tail -20 "$LOG"
  stop
fi

echo "$URL" | pbcopy 2>/dev/null
echo
echo "=============================================================="
echo "  LINK DASHBOARD (bisa dibuka dari jaringan mana pun):"
echo
echo "     $URL"
echo
echo "  - Link sudah disalin, tinggal tempel (Cmd + V) ke WhatsApp."
echo "  - Link berganti setiap kali file ini dijalankan ulang."
echo "  - Jangan tutup jendela ini. Tekan Ctrl + C untuk berhenti."
echo "=============================================================="
wait "$TUN_PID"
stop
