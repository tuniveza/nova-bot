#!/usr/bin/env bash
# Computer: send this Nova Bot (and the panels from Nova Agent) to the VPS and (re)start it there.
# Run on the studio PC from the novacane-worker folder:
#   NOVA_AGENT_DIR=~/an/pj/ns/na-release vps/deploy.sh
# Settings (defaults): DESK_SSH=root@185.185.126.195  DESK_ADDRESS=nova.novacane.co.uk  DESK_ALSO=185-185-126-195.sslip.io
#   DESK_PUBLIC_URL: the address Nova Bot puts in links and emails (default https://$DESK_ADDRESS)
# It never starts the every-minute jobs (that's the cutover: vps/README.md). Secrets are typed in on
# the VPS (/srv/nova/bin/set-secrets); DESK_COPY_PC_SECRETS=1 also copies the two the PC has.
set -euo pipefail
cd "$(dirname "$0")/.."
SSH=${DESK_SSH:-root@185.185.126.195}
ADDR=${DESK_ADDRESS:-nova.novacane.co.uk}
# Other names the web front also answers to (a fallback that works without the domain)
ALSO=${DESK_ALSO:-185-185-126-195.sslip.io}
PC_ENV=${PC_ENV:-$HOME/an/pj/ns/na/.env}

echo "1/5 Panels into public/ (from ${NOVA_AGENT_DIR:-the na folder})"
node scripts/sync-apps.mjs >/dev/null

echo "2/5 Files to the VPS"
printf '%s %s\n' "$(git rev-parse --short HEAD 2>/dev/null || echo unknown)" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > VERSION
rsync -az --delete \
  --exclude node_modules --exclude .wrangler --exclude .dev.vars --exclude .git \
  --exclude test --exclude 'wrangler.vps.jsonc' \
  ./ "$SSH:/srv/nova/app/"

echo "3/5 Settings and services"
node vps/make-config.mjs "${DESK_PUBLIC_URL:-https://$ADDR}" | ssh "$SSH" "cat > /srv/nova/app/wrangler.vps.jsonc"
ssh "$SSH" "ADDR='$ADDR' ALSO='$ALSO' bash -s" <<'REMOTE'
set -euo pipefail
cd /srv/nova/app
printf 'DESK_ADDRESS=%s\nDESK_HOSTNAME=%s\nDESK_URL=https://%s\n' "$ADDR" "$ADDR" "$ADDR" > /srv/nova/desk.env
names="$ADDR"; [ -n "$ALSO" ] && [ "$ALSO" != "$ADDR" ] && names="$ADDR, $ALSO"
sed "s/{\$DESK_HOSTNAME}/$names/" vps/Caddyfile > /etc/caddy/Caddyfile
install -m 755 vps/bin/backup /srv/nova/bin/backup
install -m 755 -o root vps/bin/heal /usr/local/sbin/nova-heal
mkdir -p /srv/nova/desk-status && install -m 644 vps/desk-status/server.mjs /srv/nova/desk-status/server.mjs
# The VPS's own mail service (vps/mail): its key is made once, then Nova Bot is told to use it
mkdir -p /srv/nova/mail && install -m 644 vps/mail/server.mjs /srv/nova/mail/server.mjs
if [ ! -s /srv/nova/mail.env ]; then umask 077; printf 'MAIL_KEY=%s\nMAIL_PORT=8790\n' "$(openssl rand -hex 24)" > /srv/nova/mail.env; fi
chown nova:nova /srv/nova/mail.env; chmod 600 /srv/nova/mail.env
mailkey=$(grep '^MAIL_KEY=' /srv/nova/mail.env | cut -d= -f2-)
touch /srv/nova/secrets.env
for kv in "MAIL_API_URL=http://127.0.0.1:8790" "MAIL_KEY=$mailkey" "MAIL_FIRST=vps"; do
  k=${kv%%=*}; { grep -v "^$k=" /srv/nova/secrets.env || true; echo "$kv"; } > /srv/nova/secrets.env.new && mv /srv/nova/secrets.env.new /srv/nova/secrets.env
done
unset mailkey
# NovaBot's voice on the server (vps/voice): its key made once, then Nova Bot is told to use it
[ -s /srv/nova/voice/models/en_GB-jenny_dioco-medium.onnx ] || bash vps/voice/setup.sh
install -m 644 vps/voice/server.py /srv/nova/voice/server.py
if [ ! -s /srv/nova/voice.env ]; then umask 077; printf 'VOICE_KEY=%s\nVOICE_PORT=8791\n' "$(openssl rand -hex 24)" > /srv/nova/voice.env; fi
chown nova:nova /srv/nova/voice.env; chmod 600 /srv/nova/voice.env
voicekey=$(grep '^VOICE_KEY=' /srv/nova/voice.env | cut -d= -f2-)
for kv in "VOICE_URL=http://127.0.0.1:8791" "VOICE_KEY=$voicekey"; do
  k=${kv%%=*}; { grep -v "^$k=" /srv/nova/secrets.env || true; echo "$kv"; } > /srv/nova/secrets.env.new && mv /srv/nova/secrets.env.new /srv/nova/secrets.env
done
unset voicekey
# The from addresses (not secret): the studio's own domain, unless set already
for kv in "ENQUIRY_EMAIL_FROM=Novacane Studios <hello@novacane.co.uk>" "CAMPAIGN_FROM=Novacane Studios <hello@novacane.co.uk>"; do
  k=${kv%%=*}; grep -q "^$k=" /srv/nova/secrets.env || echo "$kv" >> /srv/nova/secrets.env
done
install -m 700 -o root vps/bin/set-secrets /srv/nova/bin/set-secrets
install -m 700 -o root vps/bin/switch-keys /srv/nova/bin/switch-keys
cp vps/systemd/*.service vps/systemd/*.timer /etc/systemd/system/
touch /srv/nova/secrets.env && chmod 600 /srv/nova/secrets.env
ln -sf /srv/nova/secrets.env /srv/nova/app/.dev.vars
mkdir -p /var/log/caddy && chown caddy:caddy /var/log/caddy
chown -R nova:nova /srv/nova
# The public files Caddy hands out itself (vps/Caddyfile, "Files"): a copy it may read, since /srv/nova
# is Nova Bot's own (its secrets and data)
mkdir -p /srv/nova-files && rsync -a --delete /srv/nova/app/public/ /srv/nova-files/
chown -R root:root /srv/nova-files && chmod -R a+rX,go-w /srv/nova-files
systemctl daemon-reload
systemctl enable --now nova-heal.timer nova-fresh.timer
systemctl enable nova-voice.service && systemctl restart nova-voice.service
REMOTE

echo "4/5 Secrets the studio PC already has (only with DESK_COPY_PC_SECRETS=1, only if missing; never shown)"
for name in $([ "${DESK_COPY_PC_SECRETS:-0}" = 1 ] && echo AGENT_NOVA_KEY ANTHROPIC_API_KEY); do
  if ! ssh "$SSH" "grep -q '^$name=' /srv/nova/secrets.env"; then
    value=$(grep -m1 "^$name=" "$PC_ENV" | cut -d= -f2- | sed 's/^["'\'']//; s/["'\'']$//')
    if [ -n "$value" ]; then
      printf '%s=%s\n' "$name" "$value" | ssh "$SSH" "cat >> /srv/nova/secrets.env"
      echo "   $name copied"
    fi
    unset value
  fi
done

echo "5/5 Packages, Nova Bot's bundle (vps/bin/build-bundle) and restart"
# Packages only when package-lock.json changed, with Nova Bot stopped first: npm ci empties node_modules,
# and doing that under a running Nova Bot crashed it half-way (spawn ETXTBSY), which once left Nova
# Agent's link half-open until both were restarted
ssh "$SSH" "cd /srv/nova/app && lock=\$(sha256sum package-lock.json | cut -c1-64) && if [ \"\$lock\" != \"\$(cat /srv/nova/.packages-lock 2>/dev/null)\" ] || [ ! -d node_modules ]; then systemctl stop nova && sudo -u nova -H npm ci --no-audit --no-fund --loglevel=error >/dev/null && echo \"\$lock\" > /srv/nova/.packages-lock && echo '   packages updated'; fi && bash vps/bin/build-bundle && systemctl enable --now nova >/dev/null 2>&1 && systemctl restart nova && systemctl enable --now nova-backup.timer >/dev/null 2>&1 && systemctl enable --now desk-status >/dev/null 2>&1 && systemctl restart desk-status && systemctl enable --now nova-mail >/dev/null 2>&1 && systemctl restart nova-mail && (systemctl reload caddy || systemctl restart caddy)"
echo "Done: https://$ADDR (every-minute jobs: $(ssh "$SSH" 'systemctl is-enabled nova-cron.timer 2>/dev/null || echo off'))"
