#!/usr/bin/env bash
# The VPS's terminal, shown in Nova Agent's Computer panel, in place of the old desktop (20 Oct 2026: no
# graphical desktop on the VPS at all any more; run on the VPS as root:
#   ssh root@185.185.126.195 'bash -s' < vps/terminal-setup.sh ).
# - ttyd on 127.0.0.1:7681 only (never public), as the nova-agent user, at /vps-terminal/: a terminal in the
#   browser in Novacane colours; and a second, read-only one on 127.0.0.1:7682 at /vps-terminal/view/ that
#   watches the same session without typing (the Computer panel's "View only", its default).
# - In it, one tmux session that carries on when the page closes (its own tmux server, "nova-terminal", so it
#   stays out of the Computer panel's Screen tab): "Dashboard" (btop, in Novacane colours) and "Shell".
# - Caddy serves it at /vps-terminal/ and asks Nova Bot first (GET /app/api/admin-check): signed-in admins
#   only, everyone else is turned away (vps/Caddyfile).
# - The old desktop (XFCE, Xorg, TigerVNC, noVNC, xrdp, LightDM) is switched off and removed, and the VPS
#   starts without graphics.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

echo "1/4 Packages"
apt-get update -qq
apt-get install -y -qq --no-install-recommends ttyd btop tmux >/dev/null
# (Ubuntu's ttyd package starts its own login terminal on 7681: not wanted, and it takes the port)
systemctl disable --now ttyd.service >/dev/null 2>&1 || true

echo "2/4 The terminal session (nova-agent)"
install -d -m 755 /etc/nova-terminal
cat > /etc/nova-terminal/tmux.conf <<'EOF'
# Nova VPS terminal (vps/terminal-setup.sh): Novacane colours, mouse on, windows numbered from 1
set -g default-terminal "tmux-256color"
set -ga terminal-overrides ",xterm-256color:Tc"
set -g mouse on
set -g base-index 1
setw -g pane-base-index 1
set -g history-limit 20000
set -g escape-time 10
set -g status-position bottom
set -g status-style "bg=#150D1F,fg=#C4A6C1"
set -g status-left-length 30
set -g status-left "#[bg=#B01D68,fg=#FFFFFF,bold]  NOVA VPS #[bg=#150D1F,fg=#B01D68] "
set -g status-interval 5
set -g status-right "#[fg=#7A1F86]#[bg=#7A1F86,fg=#FFD1EA] %H:%M #[bg=#25194D,fg=#F2D9A0] CPU #(/usr/local/sbin/nova-cpu) "
setw -g window-status-format "#[fg=#C4A6C1] #I #W "
setw -g window-status-current-format "#[bg=#FF5FA8,fg=#06040D,bold] #I #W "
set -g pane-border-style "fg=#25194D"
set -g pane-active-border-style "fg=#FF5FA8"
set -g message-style "bg=#7A1F86,fg=#FFFFFF"
set -g mode-style "bg=#B01D68,fg=#FFFFFF"
setw -g clock-mode-colour "#FF5FA8"
EOF
cat > /usr/local/sbin/nova-terminal-session <<'EOF'
#!/bin/sh
# The VPS terminal's tmux session (made the first time, then joined): Dashboard (btop) and Shell.
# With --view, joined read-only (keys typed there go nowhere).
T="tmux -L nova-terminal -f /etc/nova-terminal/tmux.conf"
if ! $T has-session -t nova 2>/dev/null; then
  $T new-session -d -s nova -n Dashboard -x 160 -y 45 "btop"
  $T new-window -t nova:2 -n Shell
  $T select-window -t nova:1
fi
[ "${1:-}" = --view ] && exec $T attach -r -t nova
exec $T attach -t nova
EOF
chmod 755 /usr/local/sbin/nova-terminal-session
# The VPS's own CPU use, for the status bar. (Not the load average: the VPS is a container, and its
# /proc/loadavg is the whole host's, other customers included, so it jumps about by itself.)
cat > /usr/local/sbin/nova-cpu <<'EOF'
#!/bin/sh
# How busy the VPS's processors are (all of them = 100%), over one second, from its own cgroup
a=$(awk '/^usage_usec/{print $2}' /sys/fs/cgroup/cpu.stat); sleep 1; b=$(awk '/^usage_usec/{print $2}' /sys/fs/cgroup/cpu.stat)
echo "$(( (b - a) / 10000 / $(nproc) ))%"
EOF
chmod 755 /usr/local/sbin/nova-cpu
# btop in Novacane colours, for nova-agent
home=$(getent passwd nova-agent | cut -d: -f6)
install -d -o nova-agent -g nova-agent "$home/.config" "$home/.config/btop" "$home/.config/btop/themes"
cat > "$home/.config/btop/themes/novacane.theme" <<'EOF'
# Novacane (vps/terminal-setup.sh): deep space, magenta, purple, pink and corona gold
theme[main_bg]="#06040D"
theme[main_fg]="#F3EEFF"
theme[title]="#FFD1EA"
theme[hi_fg]="#FF5FA8"
theme[selected_bg]="#7A1F86"
theme[selected_fg]="#FFFFFF"
theme[inactive_fg]="#6E5A78"
theme[graph_text]="#C4A6C1"
theme[meter_bg]="#25194D"
theme[proc_misc]="#F2D9A0"
theme[cpu_box]="#B01D68"
theme[mem_box]="#7A1F86"
theme[net_box]="#2B2A8C"
theme[proc_box]="#FF5FA8"
theme[div_line]="#25194D"
theme[temp_start]="#7A1F86"
theme[temp_mid]="#FF5FA8"
theme[temp_end]="#F2D9A0"
theme[cpu_start]="#7A1F86"
theme[cpu_mid]="#B01D68"
theme[cpu_end]="#FF5FA8"
theme[free_start]="#25194D"
theme[free_mid]="#2B2A8C"
theme[free_end]="#9FB4FF"
theme[cached_start]="#25194D"
theme[cached_mid]="#7A1F86"
theme[cached_end]="#C4A6C1"
theme[available_start]="#25194D"
theme[available_mid]="#B01D68"
theme[available_end]="#FFD1EA"
theme[used_start]="#7A1F86"
theme[used_mid]="#FF5FA8"
theme[used_end]="#F2D9A0"
theme[download_start]="#2B2A8C"
theme[download_mid]="#7A1F86"
theme[download_end]="#FF5FA8"
theme[upload_start]="#7A1F86"
theme[upload_mid]="#B01D68"
theme[upload_end]="#F2D9A0"
theme[process_start]="#C4A6C1"
theme[process_mid]="#FF5FA8"
theme[process_end]="#F2D9A0"
EOF
[ -s "$home/.config/btop/btop.conf" ] || printf 'color_theme = "%s"\ntheme_background = True\ntruecolor = True\nrounded_corners = True\nupdate_ms = 1500\n' "$home/.config/btop/themes/novacane.theme" > "$home/.config/btop/btop.conf"
chown -R nova-agent:nova-agent "$home/.config/btop"

echo "3/4 The terminal in the browser (ttyd, 127.0.0.1:7681)"
cat > /etc/systemd/system/nova-terminal.service <<'EOF'
# The VPS's terminal for Nova Agent's Computer panel (vps/terminal-setup.sh): ttyd on 127.0.0.1:7681 only,
# reached through Caddy's admin check at /vps-terminal/
[Unit]
Description=The VPS's terminal for Nova Agent's Computer panel (ttyd, localhost only)
After=network.target
[Service]
User=nova-agent
Group=nova-agent
Environment=TERM=xterm-256color
Environment=LANG=C.UTF-8
ExecStart=/usr/bin/ttyd --interface 127.0.0.1 --port 7681 --base-path /vps-terminal --writable --max-clients 4 \
  -t titleFixed=Nova\ VPS -t fontSize=15 -t lineHeight=1.15 -t cursorStyle=bar -t cursorBlink=true \
  -t "fontFamily=JetBrains Mono, Source Code Pro, Menlo, Consolas, monospace" -t disableLeaveAlert=true -t disableResizeOverlay=true \
  -t "theme={\"background\":\"#06040D\",\"foreground\":\"#F3EEFF\",\"cursor\":\"#FF5FA8\",\"cursorAccent\":\"#06040D\",\"selectionBackground\":\"#7A1F8680\",\"black\":\"#150D1F\",\"red\":\"#E5484D\",\"green\":\"#7FE3B0\",\"yellow\":\"#F2D9A0\",\"blue\":\"#9FB4FF\",\"magenta\":\"#FF5FA8\",\"cyan\":\"#8FD3FF\",\"white\":\"#E8DDF0\",\"brightBlack\":\"#6E5A78\",\"brightRed\":\"#FF7A7F\",\"brightGreen\":\"#A6F0C8\",\"brightYellow\":\"#FFE9B8\",\"brightBlue\":\"#C3D0FF\",\"brightMagenta\":\"#FFD1EA\",\"brightCyan\":\"#B8E6FF\",\"brightWhite\":\"#FFFFFF\"}" \
  /usr/local/sbin/nova-terminal-session
Restart=always
RestartSec=2
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/nova-terminal-view.service <<'EOF'
# The VPS's terminal, read-only (the Computer panel's View only; vps/terminal-setup.sh): ttyd on 127.0.0.1:7682
# only, reached through Caddy's admin check at /vps-terminal/view/
[Unit]
Description=The VPS's terminal, read-only, for Nova Agent's Computer panel (ttyd, localhost only)
After=network.target
[Service]
User=nova-agent
Group=nova-agent
Environment=TERM=xterm-256color
Environment=LANG=C.UTF-8
ExecStart=/usr/bin/ttyd --interface 127.0.0.1 --port 7682 --base-path /vps-terminal/view --max-clients 4 \
  -t titleFixed=Nova\ VPS\ (view\ only) -t fontSize=15 -t lineHeight=1.15 -t cursorStyle=bar -t cursorBlink=true \
  -t "fontFamily=JetBrains Mono, Source Code Pro, Menlo, Consolas, monospace" -t disableLeaveAlert=true -t disableResizeOverlay=true \
  -t "theme={\"background\":\"#06040D\",\"foreground\":\"#F3EEFF\",\"cursor\":\"#FF5FA8\",\"cursorAccent\":\"#06040D\",\"selectionBackground\":\"#7A1F8680\",\"black\":\"#150D1F\",\"red\":\"#E5484D\",\"green\":\"#7FE3B0\",\"yellow\":\"#F2D9A0\",\"blue\":\"#9FB4FF\",\"magenta\":\"#FF5FA8\",\"cyan\":\"#8FD3FF\",\"white\":\"#E8DDF0\",\"brightBlack\":\"#6E5A78\",\"brightRed\":\"#FF7A7F\",\"brightGreen\":\"#A6F0C8\",\"brightYellow\":\"#FFE9B8\",\"brightBlue\":\"#C3D0FF\",\"brightMagenta\":\"#FFD1EA\",\"brightCyan\":\"#B8E6FF\",\"brightWhite\":\"#FFFFFF\"}" \
  /usr/local/sbin/nova-terminal-session --view
Restart=always
RestartSec=2
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now nova-terminal.service nova-terminal-view.service >/dev/null
systemctl restart nova-terminal.service nova-terminal-view.service

echo "4/4 No graphical desktop"
for u in nova-desktop-web.socket nova-desktop-web.service nova-desktop.service xrdp.service xrdp-sesman.service lightdm.service; do
  systemctl disable --now "$u" >/dev/null 2>&1 || true
done
rm -f /etc/systemd/system/nova-desktop.service /etc/systemd/system/nova-desktop-web.service /etc/systemd/system/nova-desktop-web.socket /usr/local/sbin/nova-desktop-run
systemctl set-default multi-user.target >/dev/null
# (anything still running from the old desktop session)
pkill -u nova-agent -f 'Xtigervnc|xfce4-|xfwm4|xfdesktop|xfsettingsd|dbus-launch|gvfs|panel-|nm-applet|light-locker|pulseaudio|tumblerd' 2>/dev/null || true
apt-get purge -y -qq 'xfce4*' xfwm4 'xfdesktop4*' 'thunar*' mousepad 'tumbler*' 'tigervnc-*' novnc python3-websockify xrdp xorgxrdp \
  lightdm 'light-locker*' xorg 'xserver-*' x11-apps x11-session-utils xinit network-manager-gnome pulseaudio pulseaudio-utils \
  'gvfs*' dbus-x11 xorg-docs-core >/dev/null 2>&1 || true
apt-get autoremove -y -qq --purge >/dev/null 2>&1 || true
systemctl daemon-reload
echo "Done: the terminal is at /vps-terminal/ (admins only); the VPS starts without graphics."
