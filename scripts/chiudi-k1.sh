#!/usr/bin/env bash
# Chiude K-1: mette in piedi un firewall di input per questa macchina, con un annullamento
# automatico se la macchina diventa irraggiungibile.
#
# Va lanciato una volta con sudo, da una sessione SSH o dalla tailnet, non da una console locale:
# la prova che conta e' che la macchina risponda ancora DOPO l'applicazione.
#
#   sudo ./scripts/chiudi-k1.sh            applica, con 180 secondi per confermare
#   sudo ./scripts/chiudi-k1.sh --revert   toglie la tabella e spegne l'unita'
#
# Se la sessione cade o la risposta non arriva entro 180 secondi, la tabella viene cancellata da sola
# e la macchina torna com'era.
set -euo pipefail

radice="$(cd "$(dirname "$0")/.." && pwd)"
sorgente="$radice/deploy/nftables"
tabella="inet kepler_guard"
unita="kepler-guard.service"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Serve root. Rilancia con: sudo $0 ${1:-}" >&2
  exit 1
fi

if ! command -v nft >/dev/null 2>&1; then
  echo "Manca nft. Su Arch: pacman -S nftables" >&2
  exit 1
fi

if [[ "${1:-}" == "--revert" ]]; then
  systemctl disable --now "$unita" 2>/dev/null || true
  nft delete table "$tabella" 2>/dev/null || true
  rm -f "/etc/systemd/system/$unita" /etc/nftables/kepler-guard.nft
  systemctl daemon-reload
  echo "Guardia rimossa. Le regole di ufw e Docker non sono state toccate."
  exit 0
fi

echo "1/4  Controllo la sintassi, senza applicare niente"
nft -c -f "$sorgente/kepler-guard.nft"

echo
echo "2/4  Porte in ascolto adesso (quelle che la policy drop copre):"
ss -tulpnH | awk '{print "     " $1, $5, $7}' | sort -u | head -20

echo
echo "3/4  Applico la tabella. Hai 180 secondi per confermare."
echo "     Da un'altra finestra: ssh, tailscale, o apri questa pagina nel browser."
marker="$(mktemp)"
trap 'rm -f "$marker"' EXIT
setsid sh -c "sleep 180; [ -f '$marker' ] || nft delete table $tabella" >/dev/null 2>&1 &
nft -f "$sorgente/kepler-guard.nft"
nft list table "$tabella" | head -5

echo
echo "4/4  La macchina risponde ancora? Se dici no, o non rispondi entro 180 secondi, torno indietro."
risposta=""
read -r -p "     Risponde? [y/N] " risposta || true
if [[ "$risposta" != "y" && "$risposta" != "Y" ]]; then
  nft delete table "$tabella"
  echo "     Annullato: la tabella e' stata cancellata, la macchina e' come prima."
  exit 1
fi

touch "$marker"
install -D -m 0644 "$sorgente/kepler-guard.nft" /etc/nftables/kepler-guard.nft
install -m 0644 "$sorgente/$unita" "/etc/systemd/system/$unita"
systemctl daemon-reload
systemctl enable --now "$unita"

echo
echo "Fatto. La guardia riparte a ogni avvio:"
nft list table "$tabella" | head -8
echo
echo "Per toglierla: sudo $0 --revert"
