#!/usr/bin/env bash
# Start only processes owned by this test deployment; credentials are server-local.
set -euo pipefail
ANNOTATION_ROOT="${ANNOTATION_ROOT:-/root/autodl-tmp/annotation-platform}"
set -a
source "$ANNOTATION_ROOT/service.env"
set +a
mkdir -p "$ANNOTATION_ROOT/logs"
# The generation worker is independent: an API-only restart preserves its loaded checkpoint.
if ! curl -fsS http://127.0.0.1:8767/health >/dev/null 2>&1; then
  if [[ ! -f "$ANNOTATION_ROOT/generation.pid" ]] || ! kill -0 "$(cat "$ANNOTATION_ROOT/generation.pid")" 2>/dev/null; then
    nohup /root/DeepSearch/.venv/bin/python "$ANNOTATION_ROOT/semantic-search/generation_server.py" \
      >"$ANNOTATION_ROOT/logs/generation.log" 2>&1 &
    echo $! >"$ANNOTATION_ROOT/generation.pid"
  fi
fi
# Verified model files gate the optional worker; API-only restarts keep it loaded.
if [[ -f "$ANNOTATION_ROOT/models/Qwen3-VL-Reranker-2B/deployment.json" ]] && ! curl -fsS http://127.0.0.1:8768/health >/dev/null 2>&1; then
  if [[ ! -f "$ANNOTATION_ROOT/reranker.pid" ]] || ! kill -0 "$(cat "$ANNOTATION_ROOT/reranker.pid")" 2>/dev/null; then
    nohup /root/DeepSearch/.venv/bin/python "$ANNOTATION_ROOT/semantic-search/reranker_server.py" \
      >"$ANNOTATION_ROOT/logs/reranker.log" 2>&1 &
    echo $! >"$ANNOTATION_ROOT/reranker.pid"
  fi
fi
# AWQ dependencies are isolated; API restarts retain all loaded model workers.
if [[ -f "$ANNOTATION_ROOT/models/Qwen2.5-VL-7B-Instruct-AWQ/deployment.json" ]] && ! curl -fsS http://127.0.0.1:8769/health >/dev/null 2>&1; then
  if [[ ! -f "$ANNOTATION_ROOT/multimodal.pid" ]] || ! kill -0 "$(cat "$ANNOTATION_ROOT/multimodal.pid")" 2>/dev/null; then
    nohup "$ANNOTATION_ROOT/multimodal-venv/bin/python" "$ANNOTATION_ROOT/semantic-search/multimodal_server.py" \
      >"$ANNOTATION_ROOT/logs/multimodal.log" 2>&1 &
    echo $! >"$ANNOTATION_ROOT/multimodal.pid"
  fi
fi
if ! curl -fsS http://127.0.0.1:9002/minio/health/live >/dev/null; then
  MINIO_ROOT_USER="$ANNOTATION_S3_ACCESS_KEY" MINIO_ROOT_PASSWORD="$ANNOTATION_S3_SECRET_KEY" \
    nohup /root/autodl-tmp/apps/minio/minio server "$ANNOTATION_ROOT/objects" \
    --address 127.0.0.1:9002 --console-address 127.0.0.1:9003 \
    >"$ANNOTATION_ROOT/logs/minio.log" 2>&1 &
  echo $! >"$ANNOTATION_ROOT/minio.pid"
fi
if [[ -f "$ANNOTATION_ROOT/api.pid" ]] && kill -0 "$(cat "$ANNOTATION_ROOT/api.pid")" 2>/dev/null; then
  echo 'Annotation test API already running'
  exit 0
fi
nohup /root/DeepSearch/.venv/bin/python "$ANNOTATION_ROOT/semantic-search/run.py" \
  >"$ANNOTATION_ROOT/logs/api.log" 2>&1 &
echo $! >"$ANNOTATION_ROOT/api.pid"
