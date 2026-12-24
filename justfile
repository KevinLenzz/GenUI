# Start frontend and backend development services in parallel.
[parallel]
dev: frontend backend

# Start the Svelte frontend dev server.
frontend:
    cd frontend/gen_ui && pnpm dev

# Start the FastAPI backend dev server.
backend:
    cd backend && pixi run start

# Build the standalone single-file pure frontend page -> frontend/gen_ui/dist-single/index.html.
build-single:
    cd frontend/gen_ui && pnpm build:single

# Build the standalone single-file pure frontend page and open it in the default browser.
standalone: build-single
    #!/usr/bin/env bash
    set -euo pipefail
    file="$(pwd)/frontend/gen_ui/dist-single/index.html"
    if [ ! -f "$file" ]; then
        echo "Build output not found: $file" >&2
        exit 1
    fi
    echo "Opening $file"
    if command -v wslview >/dev/null 2>&1; then
        nohup wslview "$file" >/dev/null 2>&1 &
    elif command -v xdg-open >/dev/null 2>&1; then
        nohup xdg-open "$file" >/dev/null 2>&1 &
    elif command -v open >/dev/null 2>&1; then
        nohup open "$file" >/dev/null 2>&1 &
    elif command -v cmd.exe >/dev/null 2>&1; then
        cmd.exe /c start "" "$(wslpath -w "$file")"
    else
        python3 -c 'import pathlib, sys, webbrowser; webbrowser.open(pathlib.Path(sys.argv[1]).resolve().as_uri())' "$file"
    fi
