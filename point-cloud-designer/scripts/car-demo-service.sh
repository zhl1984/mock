#!/usr/bin/env bash
# car-demo 后台服务管理：start | stop | restart | status
# 用法: ./scripts/car-demo-service.sh {start|stop|restart|status}

set -euo pipefail

PORT="${PORT:-3200}"
HOST="${HOST:-0.0.0.0}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
LOG_DIR="${ROOT_DIR}/logs"
PID_FILE="${LOG_DIR}/car-demo.pid"
LOG_FILE="${LOG_DIR}/car-demo.log"
DIST_DIR="${ROOT_DIR}/dist"

mkdir -p "${LOG_DIR}"

is_pid_running() {
  local pid="$1"
  [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null
}

read_pid() {
  if [[ -f "${PID_FILE}" ]]; then
    tr -d '[:space:]' < "${PID_FILE}" || true
  fi
}

cleanup_stale_pid() {
  local pid
  pid="$(read_pid)"
  if [[ -n "${pid}" ]] && ! is_pid_running "${pid}"; then
    echo "发现过期 PID 文件（进程 ${pid} 已不存在），已清理。"
    rm -f "${PID_FILE}"
  fi
}

run_build() {
  echo "正在执行 npm run build ..."
  (cd "${ROOT_DIR}" && npm run build)
  if [[ ! -d "${DIST_DIR}" ]] || [[ -z "$(ls -A "${DIST_DIR}" 2>/dev/null || true)" ]]; then
    echo "错误: build 后仍无 dist 目录，请检查构建日志。" >&2
    exit 1
  fi
}

# 0 = 需要重建（dist 缺失，或源码比 dist 新）
dist_needs_rebuild() {
  if [[ ! -d "${DIST_DIR}" ]] || [[ -z "$(ls -A "${DIST_DIR}" 2>/dev/null || true)" ]]; then
    return 0
  fi

  local marker="${DIST_DIR}/index.html"
  if [[ ! -f "${marker}" ]]; then
    return 0
  fi

  local paths=(
    "${ROOT_DIR}/src"
    "${ROOT_DIR}/public"
    "${ROOT_DIR}/index.html"
    "${ROOT_DIR}/package.json"
    "${ROOT_DIR}/package-lock.json"
    "${ROOT_DIR}/vite.config.ts"
    "${ROOT_DIR}/vite.config.build.ts"
    "${ROOT_DIR}/vite.config.local.js"
    "${ROOT_DIR}/tsconfig.json"
    "${ROOT_DIR}/tsconfig.node.json"
  )

  local p
  for p in "${paths[@]}"; do
    [[ -e "${p}" ]] || continue
    if [[ -d "${p}" ]]; then
      if find "${p}" -type f -newer "${marker}" -print -quit 2>/dev/null | grep -q .; then
        return 0
      fi
    elif [[ "${p}" -nt "${marker}" ]]; then
      return 0
    fi
  done

  return 1
}

# $1: auto（缺 dist 或源码更新时构建）| force（始终构建）| skip（仅校验 dist 存在）
ensure_dist() {
  local mode="${1:-auto}"
  if [[ "${mode}" == "skip" ]]; then
    if [[ ! -d "${DIST_DIR}" ]] || [[ -z "$(ls -A "${DIST_DIR}" 2>/dev/null || true)" ]]; then
      echo "错误: dist 不存在，请先 npm run build。" >&2
      exit 1
    fi
    return 0
  fi
  if [[ "${mode}" == "force" ]]; then
    echo "强制重新构建静态资源 ..."
    run_build
    return 0
  fi
  if dist_needs_rebuild; then
    echo "未找到 dist，或源码比 dist 更新，正在构建 ..."
    run_build
  else
    echo "dist 已是最新，跳过构建。"
  fi
}

cmd_start() {
  local build_mode="${1:-auto}"
  cleanup_stale_pid
  local pid
  pid="$(read_pid)"
  if [[ -n "${pid}" ]] && is_pid_running "${pid}"; then
    echo "服务已在运行中（PID=${pid}，端口=${PORT}）。"
    echo "访问: http://${HOST}:${PORT}/"
    return 0
  fi

  ensure_dist "${build_mode}"

  echo "正在启动 car-demo（监听 ${HOST}:${PORT}）..."
  cd "${ROOT_DIR}"
  # serve: -s SPA fallback；-l 绑定地址
  nohup npx --yes serve -s dist -l "tcp://${HOST}:${PORT}" >>"${LOG_FILE}" 2>&1 &
  local new_pid=$!
  echo "${new_pid}" >"${PID_FILE}"

  # 短暂等待确认进程仍存活
  sleep 1
  if ! is_pid_running "${new_pid}"; then
    rm -f "${PID_FILE}"
    echo "错误: 启动失败，请查看日志: ${LOG_FILE}" >&2
    tail -n 30 "${LOG_FILE}" 2>/dev/null || true
    exit 1
  fi

  echo "已启动。PID=${new_pid}，端口=${PORT}"
  echo "日志: ${LOG_FILE}"
  echo "访问: http://${HOST}:${PORT}/"
}

cmd_stop() {
  cleanup_stale_pid
  local pid
  pid="$(read_pid)"
  if [[ -z "${pid}" ]]; then
    echo "服务未运行（无有效 PID 文件）。"
    return 0
  fi

  if ! is_pid_running "${pid}"; then
    rm -f "${PID_FILE}"
    echo "服务未运行（已清理过期 PID）。"
    return 0
  fi

  echo "正在停止服务（PID=${pid}）..."
  # 先温和终止，再强制
  kill "${pid}" 2>/dev/null || true
  local i=0
  while is_pid_running "${pid}" && [[ $i -lt 20 ]]; do
    sleep 0.25
    i=$((i + 1))
  done
  if is_pid_running "${pid}"; then
    echo "进程未退出，发送 SIGKILL..."
    kill -9 "${pid}" 2>/dev/null || true
  fi
  rm -f "${PID_FILE}"
  echo "已停止。"
}

cmd_restart() {
  # 始终先 build（旧进程仍可短暂提供服务），再 stop + start，避免 git pull 后仍托管旧 dist
  ensure_dist force
  cmd_stop
  cmd_start skip
}

cmd_status() {
  cleanup_stale_pid
  local pid
  pid="$(read_pid)"
  if [[ -n "${pid}" ]] && is_pid_running "${pid}"; then
    echo "状态: 运行中"
    echo "PID:  ${pid}"
    echo "端口: ${PORT}"
    echo "绑定: ${HOST}:${PORT}"
    echo "访问: http://${HOST}:${PORT}/"
    echo "日志: ${LOG_FILE}"
    echo "PID 文件: ${PID_FILE}"
    if command -v ss >/dev/null 2>&1; then
      echo "监听:"
      ss -ltnp 2>/dev/null | grep -E ":${PORT}\\b" || true
    elif command -v netstat >/dev/null 2>&1; then
      echo "监听:"
      netstat -ltnp 2>/dev/null | grep -E ":${PORT}\\b" || true
    fi
  else
    echo "状态: 未运行"
    echo "端口: ${PORT}（配置）"
    echo "日志: ${LOG_FILE}"
  fi
  if [[ -f "${LOG_FILE}" ]]; then
    echo ""
    echo "---- 最近日志（末尾 15 行）----"
    tail -n 15 "${LOG_FILE}" || true
  fi
}

usage() {
  cat <<EOF
用法: $(basename "$0") {start|stop|restart|status}

  start    若 dist 缺失或源码比 dist 新则先 npm run build，再后台启动（默认 ${HOST}:${PORT}）
  stop     按 PID 文件停止服务并清理
  restart  始终 npm run build，再 stop + start（适合 git pull 后）
  status   查看运行状态、PID、端口与最近日志

环境变量:
  PORT   监听端口（默认 3200）
  HOST   绑定地址（默认 0.0.0.0）

示例:
  ./scripts/car-demo-service.sh start
  PORT=8080 ./scripts/car-demo-service.sh start
  ./scripts/car-demo-service.sh restart
  ./scripts/car-demo-service.sh status
EOF
}

main() {
  local action="${1:-}"
  case "${action}" in
    start) cmd_start auto ;;
    stop) cmd_stop ;;
    restart) cmd_restart ;;
    status) cmd_status ;;
    -h|--help|help|"") usage; [[ -n "${action}" ]] || exit 1 ;;
    *)
      echo "未知命令: ${action}" >&2
      usage
      exit 1
      ;;
  esac
}

main "$@"
