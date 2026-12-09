#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-http://127.0.0.1:8080}"
EMAIL="kepler-smoke-$(date +%s)-${RANDOM}@example.com"
PASSWORD="kepler-smoke-password"

command -v curl >/dev/null || { echo "curl is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }

field() {
  python3 -c 'import json,sys; print(json.load(sys.stdin)[sys.argv[1]])' "$1"
}

fail() {
  echo "smoke failed: $*" >&2
  exit 1
}

echo "Kepler API smoke test against $API_URL"

health="$(curl -fsS "$API_URL/health")"
[ "$(printf '%s' "$health" | field status)" = "ok" ] || fail "health is not ok: $health"

unauthorized="$(curl -s -o /dev/null -w '%{http_code}' "$API_URL/api/v1/projects")"
[ "$unauthorized" = "401" ] || fail "expected 401 without a token, got $unauthorized"

registered="$(curl -fsS -X POST "$API_URL/api/v1/auth/register" \
  -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")"
token="$(printf '%s' "$registered" | field token)"
[ -n "$token" ] || fail "registration returned no token"

project="$(curl -fsS -X POST "$API_URL/api/v1/projects" \
  -H "authorization: Bearer $token" \
  -H 'content-type: application/json' \
  -d '{"name":"Smoke project"}')"
project_id="$(printf '%s' "$project" | field id)"

run="$(curl -fsS -X POST "$API_URL/api/v1/runs" \
  -H "authorization: Bearer $token" \
  -H 'content-type: application/json' \
  -d "{\"project_id\":\"$project_id\",\"goal\":\"Prove the control plane end to end\"}")"
run_id="$(printf '%s' "$run" | field id)"

task="$(curl -fsS -X POST "$API_URL/api/v1/runs/$run_id/tasks" \
  -H "authorization: Bearer $token" \
  -H 'content-type: application/json' \
  -d '{"agent":"backend","title":"Validate the payload","acceptance_criteria":"Invalid input returns 422"}')"
task_status="$(printf '%s' "$task" | field status)"
[ "$task_status" = "pending" ] || fail "new task should be pending, got $task_status"

tree="$(curl -fsS "$API_URL/api/v1/projects/$project_id/tree" \
  -H "authorization: Bearer $token")"
printf '%s' "$tree" | python3 -c '
import json, sys
tree = json.load(sys.stdin)
runs = tree.get("runs", [])
tasks = [task for run in runs for group in run.get("agents", []) for task in group.get("tasks", [])]
assert len(runs) == 1, f"expected 1 run, got {len(runs)}"
assert len(tasks) == 1, f"expected 1 task, got {len(tasks)}"
assert tasks[0]["status"] == "pending", tasks[0]["status"]
'

echo "smoke ok: account, project, run, task and tree are live"
