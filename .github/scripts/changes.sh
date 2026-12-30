#!/bin/bash
# 무엇이 바뀌었는지 보고 필요한 시험만 하게 한다. 사용법: changes.sh 바뀌기_전_커밋
set -euo pipefail

files="$(git diff --name-only "$1" HEAD)"

changed() {
  grep -qE "$1" <<< "$files" && echo true || echo false
}

echo "frontend=$(changed '^(frontend|\.github)/')"
# 꿀팁 원본은 frontend/ 에 있지만 서버도 함께 쓴다
echo "backend=$(changed '^(backend|frontend/public/data|\.github)/')"

# 합친 결과가 PR 에서 시험을 통과한 코드와 똑같으면 다시 시험하지 않는다. 최신 main 을 넣지 않고 합쳤으면 다르다
tested=false
if [ "${GITHUB_EVENT_NAME:-}" = push ] && git rev-parse -q --verify HEAD^2 > /dev/null && git diff --quiet HEAD^2 HEAD; then
  passed="$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/deploy.yml/runs?event=pull_request&status=success&head_sha=$(git rev-parse HEAD^2)" --jq .total_count)"
  [ "$passed" -gt 0 ] && tested=true
fi
echo "tested=$tested"
