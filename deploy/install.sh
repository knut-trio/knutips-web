#!/bin/bash
# 학교 리눅스 컴퓨터에서 한 번만 실행한다: sudo ./deploy/install.sh
# 1분마다 새 이미지가 있는지 보고, 있으면 받아서 다시 켠다. compose.yaml 을 고치면 다시 실행한다.
set -euo pipefail

install -D -m 644 "$(dirname "$0")/compose.yaml" /opt/knutips/compose.yaml

cat > /etc/systemd/system/knutips-update.service <<'UNIT'
[Unit]
Description=KNUTIPS 새 버전 받기
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=/opt/knutips
ExecStart=/usr/bin/docker compose pull --quiet
ExecStart=/usr/bin/docker compose up --detach --quiet-pull
# 이름을 잃은 예전 KNUTIPS 이미지만 지운다
ExecStart=/usr/bin/docker image prune --force --filter label=org.opencontainers.image.source=https://github.com/knut-trio/knutips-web
UNIT

cat > /etc/systemd/system/knutips-update.timer <<'UNIT'
[Unit]
Description=1분마다 KNUTIPS 새 버전 확인

[Timer]
OnBootSec=1min
OnUnitInactiveSec=1min
AccuracySec=5s

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl start knutips-update.service
systemctl enable --now knutips-update.timer
echo "끝났어요. http://localhost:8080 을 열어 보세요."
