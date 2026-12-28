#!/usr/bin/env bash
# Installa o aggiorna ZoomDex su un server Linux e lo pubblica in https con Tailscale Funnel.
# Resta isolato: cartella, utente e Node propri, ascolta solo in locale. Non modifica altri servizi.
#   Installare o aggiornare:  sudo bash installa.sh
#   Togliere tutto:           sudo bash installa.sh rimuovi
set -euo pipefail
B=/opt/zoomdex; ENV=/etc/zoomdex.env; UNIT=/etc/systemd/system/zoomdex.service; REPO=https://github.com/variantcity/zoomdex
dico() { printf '\n\033[1m%s\033[0m\n' "$*"; }; muori() { printf '\nMi fermo: %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || muori "serve sudo (sudo bash installa.sh)"
command -v systemctl >/dev/null || muori "questo server non usa systemd"
# shellcheck disable=SC1090
if [ -f "$ENV" ]; then . "$ENV"; fi

if [ "${1:-}" = rimuovi ]; then
  [ -n "${PORTA_WEB:-}" ] && tailscale funnel --https="$PORTA_WEB" off 2>/dev/null || true
  systemctl disable --now zoomdex-aggiorna.timer zoomdex 2>/dev/null || true; rm -rf "$B" "$ENV" "$UNIT" /etc/systemd/system/zoomdex-aggiorna.{service,timer}; systemctl daemon-reload; id zoomdex >/dev/null 2>&1 && userdel zoomdex || true
  dico "ZoomDex rimosso."; exit 0
fi

dico "1. Controlli"
command -v tailscale >/dev/null || muori "Tailscale non è installato"; tailscale status >/dev/null 2>&1 || muori "Tailscale non è collegato (prova: sudo tailscale up)"
for c in git curl tar; do command -v $c >/dev/null || muori "manca $c (sudo apt install $c)"; done
echo "Tailscale collegato."

dico "2. Codice della partita"
if [ -z "${CODICE:-}" ]; then read -rp "Scegli una parola segreta (lettere e numeri): " CODICE </dev/tty; fi
[[ "$CODICE" =~ ^[A-Za-z0-9-]{4,40}$ ]] || muori "usa da 4 a 40 lettere, numeri o trattini"

if [ -z "${AUTO:-}" ]; then read -rp "Aggiornare il sito da solo quando cambia il codice su GitHub? [s/n] " AUTO </dev/tty; fi
case "$AUTO" in [sSyY]*) AUTO=si;; *) AUTO=no;; esac

dico "3. File"
id zoomdex >/dev/null 2>&1 || useradd --system --home-dir "$B" --shell /usr/sbin/nologin zoomdex
mkdir -p "$B"
if [ -d "$B/app/.git" ]; then git -C "$B/app" fetch -q --depth 1 origin main; git -C "$B/app" reset -q --hard origin/main; else git clone -q --depth 1 "$REPO" "$B/app"; fi
NODE=$(command -v node || true)
if [ -z "$NODE" ] || [ "$("$NODE" -p 'process.versions.node.split(".")[0]')" -lt 20 ] || [[ "$NODE" == /root/* || "$NODE" == /home/* ]]; then
  NODE="$B/node/bin/node"
  if [ ! -x "$NODE" ]; then
    case "$(uname -m)" in x86_64) A=x64;; aarch64) A=arm64;; *) muori "processore non previsto: $(uname -m)";; esac
    L=https://nodejs.org/dist/latest-v22.x; T=$(mktemp -d); curl -fsSL $L/SHASUMS256.txt -o "$T/somme"; F=$(sed -n "s/.*  \(node-v[0-9.]*-linux-$A\.tar\.gz\)\$/\1/p" "$T/somme")
    curl -fsSL "$L/$F" -o "$T/$F"; (cd "$T" && grep " $F\$" somme | sha256sum -c --quiet) || muori "il file di Node scaricato non è integro"
    mkdir -p "$B/node"; tar xzf "$T/$F" -C "$B/node" --strip-components 1; rm -rf "$T"
  fi
fi
echo "Node $("$NODE" -v)"; chmod -R a+rX "$B"

dico "4. Servizio"
libera() { [ -z "$(ss -Hltn "sport = :$1")" ]; }
if [ -z "${PORT:-}" ]; then for PORT in $(seq 3010 3050); do libera "$PORT" && break; done; fi
umask 077; printf 'CODICE=%s\nPORT=%s\nHOST=127.0.0.1\nPORTA_WEB=%s\nAUTO=%s\n' "$CODICE" "$PORT" "${PORTA_WEB:-}" "$AUTO" > "$ENV"; umask 022
cat > "$UNIT" <<U
[Unit]
Description=ZoomDex
After=network-online.target
[Service]
User=zoomdex
EnvironmentFile=$ENV
WorkingDirectory=$B/app
ExecStart=$NODE server.js
Restart=always
RestartSec=3
MemoryMax=400M
CPUWeight=50
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
U
systemctl daemon-reload; systemctl enable -q zoomdex; systemctl restart zoomdex
for _ in $(seq 1 20); do curl -fs "http://127.0.0.1:$PORT/api/stato" >/dev/null && break; sleep .5; done
curl -fs "http://127.0.0.1:$PORT/api/stato" >/dev/null || { journalctl -u zoomdex -n 15 --no-pager; muori "il servizio non risponde"; }
echo "In funzione sulla porta locale $PORT."

# Aggiornamento automatico: ogni 5 minuti scarica i file nuovi e riavvia solo se qualcosa è cambiato.
# Aggiorna solo l'app, che gira senza privilegi: questo script non viene mai rilanciato da solo.
if [ "$AUTO" = si ]; then
  cat > "$B/aggiorna.sh" <<U
#!/usr/bin/env bash
set -euo pipefail
cd $B/app; prima=\$(git rev-parse HEAD); git fetch -q --depth 1 origin main
[ "\$prima" = "\$(git rev-parse origin/main)" ] && exit 0
git reset -q --hard origin/main; chmod -R a+rX $B/app
if $NODE --check server.js; then systemctl restart zoomdex; else git reset -q --hard "\$prima"; fi
U
  chmod 700 "$B/aggiorna.sh"
  printf '[Unit]\nDescription=Aggiorna ZoomDex da GitHub\n[Service]\nType=oneshot\nExecStart=%s/aggiorna.sh\n' "$B" > /etc/systemd/system/zoomdex-aggiorna.service
  printf '[Unit]\nDescription=Aggiorna ZoomDex da GitHub\n[Timer]\nOnBootSec=2min\nOnUnitActiveSec=5min\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/zoomdex-aggiorna.timer
  systemctl daemon-reload; systemctl enable -q --now zoomdex-aggiorna.timer; echo "Aggiornamento automatico attivo."
else systemctl disable -q --now zoomdex-aggiorna.timer 2>/dev/null || true; fi

dico "5. Indirizzo https con Tailscale Funnel"
if [ -z "${PORTA_WEB:-}" ]; then
  USATE=$(tailscale serve status --json 2>/dev/null || echo '{}')
  for P in 443 8443 10000; do if ! grep -q ":$P\"\|\"$P\"" <<<"$USATE"; then PORTA_WEB=$P; break; fi; done
  [ -n "${PORTA_WEB:-}" ] || muori "le tre porte di Funnel sono già usate da altro (tailscale serve status)"
fi
echo "Se compare un link, aprilo e conferma: serve solo la prima volta."
tailscale funnel --bg --https="$PORTA_WEB" "http://127.0.0.1:$PORT" || muori "Funnel non è partito: leggi il messaggio qui sopra, poi rilancia lo script"
sed -i "s/^PORTA_WEB=.*/PORTA_WEB=$PORTA_WEB/" "$ENV"
ST=$(tailscale status --json); N=$(sed -n 's/.*"DNSName": *"\([^"]*\)".*/\1/p' <<<"$ST" | sed -n 1p); N=${N%.}
dico "Fatto. Aprite questo indirizzo sui due telefoni:"
[ "$PORTA_WEB" = 443 ] && echo "  https://$N" || echo "  https://$N:$PORTA_WEB"
echo "Il codice della partita è quello che hai scelto."
