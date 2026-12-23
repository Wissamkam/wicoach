#!/bin/zsh
# Lance Wicoach automatiquement à l'ouverture de ta session Mac (service launchd utilisateur).
#   outils/demarrage_auto.sh installer     → installe et démarre tout de suite
#   outils/demarrage_auto.sh desinstaller  → arrête et retire le démarrage automatique
# Le site reste accessible uniquement sur ce Mac : http://127.0.0.1:8770
set -e
LABEL="fr.coach.carnet"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PROJET="$(cd "$(dirname "$0")/.." && pwd)"
PY="$(command -v python3)"
LOG="$HOME/Library/Logs/carnet-de-coaching.log"

case "${1:-}" in
  installer)
    if lsof -nP -iTCP:8770 -sTCP:LISTEN >/dev/null 2>&1 && ! launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
      echo "Le port 8770 est déjà pris (fenêtre Terminal de Wicoach ouverte ?). Ferme-la, puis relance."
      exit 1
    fi
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>$PY</string><string>$PROJET/serveur.py</string></array>
  <key>WorkingDirectory</key><string>$PROJET</string>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$HOME/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PL
    plutil -lint "$PLIST" >/dev/null
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    sleep 2
    curl -s -o /dev/null http://127.0.0.1:8770/api/db && echo "Installé : http://127.0.0.1:8770" || echo "Le site ne répond pas. Journal : $LOG"
    ;;
  desinstaller)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Démarrage automatique retiré."
    ;;
  *)
    sed -n '2,5p' "$0"
    ;;
esac
