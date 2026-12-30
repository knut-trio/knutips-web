#!/bin/bash
# 학교 리눅스 컴퓨터에서 한 번만 실행한다: sudo ./deploy/install.sh
# 화면, 서버, DB, AI 를 켜고 AI 모델(약 18GB)을 받는다.
# 1분마다 새 이미지가 있는지 보고, 있으면 받아서 다시 켠다. compose.yaml 을 고치면 다시 실행한다.
set -euo pipefail

source_file="$(realpath "$(dirname "$0")")/compose.yaml"
mkdir -p /opt/knutips
cd /opt/knutips

# DB 비밀번호는 처음 한 번만 만든다. 이 컴퓨터에만 있고 관리자만 읽는다
if [ ! -f .env ]; then
  password="$(openssl rand -hex 24)"
  (umask 077 && echo "DB_PASSWORD=$password" > .env)
fi

# Docker 안에서 그래픽카드가 보이지 않으면 돌고 있는 것을 건드리지 않고 멈춘다
if ! docker compose --env-file .env -f "$source_file" run --rm --no-deps --entrypoint nvidia-smi ollama; then
  echo "위 오류를 봐 주세요. 그래픽카드를 못 찾는다는 내용이면 NVIDIA Container Toolkit 을 설치하고 다시 실행해요."
  exit 1
fi

install -m 644 "$source_file" compose.yaml

cat > /etc/systemd/system/knutips-update.service <<'UNIT'
[Unit]
Description=KNUTIPS 새 버전 받기
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=/opt/knutips
# DB 와 AI 는 저절로 바꾸지 않는다
ExecStart=/usr/bin/docker compose pull --quiet web server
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

# 이미 받은 모델은 바뀐 것이 없는지만 보고 넘어간다
docker compose up --detach --wait ollama
docker compose exec -T ollama ollama pull bge-m3 </dev/null
docker compose exec -T ollama ollama pull "$(awk '/CHAT_MODEL:/ {print $2}' compose.yaml)" </dev/null

echo "끝났어요. http://localhost:8080 을 열어 보세요."
