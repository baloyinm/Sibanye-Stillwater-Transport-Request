#!/usr/bin/env bash
# Go-live gap sheet for the demo database: repo migrations (database/supabase) not recorded on the shared Supabase project.
# Uses the library's own tool (no copy): data/supabase-install-check-sql 1.1.0 render_check.py --recorded. Names only,
# offline: it never connects to a database. Usage: LIBRARY=/path/to/Re-usable-Component tools/go_live_gaps.sh [--write]
set -uo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
lib="${LIBRARY:?set LIBRARY to a checkout of the component library}"
out="$( cd "$here" && {
  echo "## demo database migrations (database/supabase vs docs/golive/recorded-live.json)"
  python3 -I "$lib/data/supabase-install-check-sql/render_check.py" docs/golive/install-check.json --migrations-dir database/supabase --recorded docs/golive/recorded-live.json
} 2>&1 )"
if [ "${1:-}" = "--write" ]; then printf '%s\n' "$out" > "$here/docs/golive/GAPS.txt"; fi
printf '%s\n' "$out"
