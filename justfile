set shell := ["bash", "-c"]

default:
    @just --list

test:
    npm run test

# The iterating loop, cheapest first (AGENTS.md, "The loop"): types +
# the one spec that covers the change, per tweak; `gate` per commit;
# the whole e2e suite per pull request, not per edit.
types:
    npx tsc --noEmit

test-one *args:
    npx vitest run {{args}}

gate:
    npm run lint
    npx vitest run
    npm run build

e2e *args:
    npx playwright test {{args}}

test-e2e:
    npm run test:e2e

lint:
    npm run lint

build:
    npm run build

ci:
    npm run ci

format:
    npm run format

agent TASK:
    #!/usr/bin/env bash
    set -euo pipefail
    echo "Starting agentic loop for task: {{TASK}}"
    echo "Loop: implement -> test -> fix (max 3 attempts)."
    echo "On repeated failure: stop and write docs/blockers/<task>.md per AGENTS.md."

verify-agent:
    #!/usr/bin/env bash
    set -euo pipefail
    just gate
    echo "All contracts green."

# The Linux desktop's real engine (WebKitGTK), headless; needs
# `npm run dev`. Name cases to run only those; FOLIO_WEBKITGTK_VISIBLE=1
# shows the windows.
test-webkitgtk *cases:
    python3 tests/webkitgtk/run.py {{cases}}

# The webview's cache keeps a module graph naming dep chunks the dev
# server has since re-optimized away - the "Importing a module script
# failed" that survives a restart (docs/specs/diagrams-mermaid.md).
# Documents, drafts and settings are NOT in it. Quit the app first, then:
# delete the desktop webview's HTTP cache.
clear-webview-cache:
    rm -rf "$HOME/.local/share/io.github.tinpotnick.folio/WebKitCache"
    echo "Cleared the desktop webview's HTTP cache - restart the app."

# How folio is being found and installed: release downloads (including
# Fedora dnf installs), per-day traffic for the last 14 days, stars.
# The nightly stats page on the live site: scripts/stats-doc.sh +
# .github/workflows/stats.yml (docs/specs/package-repos.md).
stats:
    scripts/stats.sh
