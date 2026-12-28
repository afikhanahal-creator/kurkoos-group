#!/bin/bash
# The fast checks Claude must pass before it finishes a turn (run by .claude/hooks/on-stop.sh).
# Exit 0 when all pass, 1 when one fails (its output goes to stderr). A few seconds in all; the slow
# suites (npm run build, scripts/finance-e2e) stay out of it and run before a merge.
cd "$(dirname "$0")/.." || exit 1
if [ ! -d node_modules ]; then
  npm ci --no-audit --no-fund --loglevel=error >/dev/null 2>&1 || { echo "check: npm ci failed" >&2; exit 1; }
fi
fail=0
for t in finance-tax-tests finance-calendar-tests finance-recurring-tests finance-report-tests \
         finance-understand-tests finance-guardian-tests site-auth-tests search-console-tests offsite-tests course-invites-tests article-overrides-tests check-links check-pages; do
  if out=$(node "scripts/$t.mjs" 2>&1); then
    echo "ok    $t"
  else
    echo "FAIL  $t"; { echo "--- $t"; echo "$out" | tail -n 25; } >&2; fail=1
  fi
done
exit $fail
