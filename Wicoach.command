#!/bin/zsh
# Double-clic : ouvre Wicoach (et le relance s'il tourne déjà en service).
cd "$(dirname "$0")/coach"
SERVICE="gui/$(id -u)/fr.coach.carnet"
if launchctl print "$SERVICE" >/dev/null 2>&1; then
  curl -s -o /dev/null http://127.0.0.1:8770/api/db || { launchctl kickstart -k "$SERVICE" && sleep 2; }
  open "http://127.0.0.1:8770"
  exit 0
fi
if curl -s -o /dev/null http://127.0.0.1:8770/api/db; then
  open "http://127.0.0.1:8770"
  exit 0
fi
(sleep 1; open "http://127.0.0.1:8770") &
exec python3 serveur.py
