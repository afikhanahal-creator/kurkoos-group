#!/bin/bash
# Stop hook: Claude may finish a turn only when scripts/check.sh passes.
# Exit 0 lets Claude stop; exit 2 sends stderr back to Claude and it keeps working; any other code
# counts as a broken hook and Claude just stops, so a failed check is turned into 2.
# Cloud sessions only: hooks run outside the sandbox, and on the owner's computer the checks would
# reach everything. (CLAUDE_CODE_REMOTE_SESSION_ID is the documented variable; both are set in the cloud.)
[ "$CLAUDE_CODE_REMOTE" = "true" ] || [ -n "$CLAUDE_CODE_REMOTE_SESSION_ID" ] || exit 0
TRIES=/tmp/check.tries
n=$(( $(cat "$TRIES" 2>/dev/null || echo 0) + 1 ))
if [ "$n" -gt 3 ]; then
  rm -f "$TRIES"
  echo "check: still failing after 3 tries; giving up. Run scripts/check.sh again before merging."
  exit 0
fi
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
if out=$(bash scripts/check.sh 2>&1); then
  rm -f "$TRIES"; echo "check: passed"; exit 0
fi
echo "$n" > "$TRIES"
echo "$out" >&2
# stdout must not be empty: with an empty stdout and "No such file" on stderr, Claude Code takes the script as missing
echo "check: failed (try $n of 3), details on stderr"
exit 2
