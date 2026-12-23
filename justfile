# Start frontend and backend development services in parallel.
[parallel]
dev: frontend backend

# Start the Svelte frontend dev server.
frontend:
    cd frontend/gen_ui && pnpm dev

# Start the FastAPI backend dev server.
backend:
    cd backend && pixi run start
