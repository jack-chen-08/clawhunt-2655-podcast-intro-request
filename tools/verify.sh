#!/usr/bin/env bash
# 干净复跑：类型检查 + 单测 + 覆盖率，输出落到 evidence/clean_run.txt
# 用法：bash tools/verify.sh
set -u
cd "$(dirname "$0")/.." || exit 1
OUT=evidence/clean_run.txt
{
  echo "=== $(pwd) @ $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
  echo
  echo "--- node/npm ---"
  node -v; npm -v
  echo
  echo "--- tsc --noEmit ---"
  npx tsc --noEmit && echo "exit=0 (0 errors)" || echo "exit=$? (见上)"
  echo
  echo "--- jest --coverage ---"
  npx jest --coverage 2>&1
  echo
  echo "--- 文件清单（不含 node_modules / coverage / .git）---"
  find . -type f \
    -not -path "./node_modules/*" -not -path "./coverage/*" -not -path "./.git/*" \
    | sort
} | tee "$OUT"
