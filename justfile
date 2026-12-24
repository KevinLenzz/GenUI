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

# Alias for building the standalone single-file pure frontend page.
standalone: build-single
