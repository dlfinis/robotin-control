# Development Guide - RoboRAG

## Quick Start (Development Mode with Hot Reload)

### Option 1: Automatic (Recommended)

```bash
# Start both backend and frontend with one command
bun run dev:full

# Or directly:
./start-dev.sh
```

This will start:
- **Backend**: http://localhost:3456 (API server)
- **Frontend**: http://localhost:5173 (Vite dev server with HMR)

### Option 2: Manual (Separate Terminals)

**Terminal 1 - Backend:**
```bash
bun run dev
# or with auto-restart on changes:
bun run dev:watch
```

**Terminal 2 - Frontend:**
```bash
bun run dev:web
# or:
cd web && bun run dev
```

## Features in Development Mode

### Hot Module Replacement (HMR)
- Frontend changes are reflected instantly without page refresh
- State is preserved when possible
- CSS changes apply immediately

### API Proxy
- Frontend at `:5173` automatically proxies `/api/*` to backend at `:3456`
- No CORS issues
- Seamless integration

### Auto-reload Backend
```bash
bun run dev:watch
```
Restarts the server automatically when backend files change.

## Production Mode

```bash
# Build frontend
bun run build

# Start production server (serves static files)
bun run dev
```

In production mode:
- Frontend is served as static files from `web/dist`
- No HMR (Hot Module Replacement)
- Single server on port 3456

## Common Development Tasks

### Add a new dependency
```bash
# Backend dependency
bun add <package>

# Frontend dependency
cd web && bun add <package>
```

### Run type checking
```bash
bun run typecheck
```

### Run linter
```bash
bun run lint
bun run lint:fix
```

### Run tests
```bash
bun test
bun test:watch
```

## Project Structure

```
robotin-control/
├── src/                    # Backend source
│   ├── app/               # Application servers
│   ├── core/              # Core services
│   └── ...
├── web/                   # Frontend source
│   ├── src/
│   │   ├── views/        # Page components
│   │   ├── components/   # Reusable components
│   │   └── stores/       # Pinia stores
│   └── vite.config.ts    # Vite configuration
├── examples/             # Example projects
└── memory-bank/          # Documentation
```

## Troubleshooting

### Port already in use
```bash
# Kill processes on ports 3456 or 5173
lsof -ti:3456 | xargs kill -9
lsof -ti:5173 | xargs kill -9
```

### HMR not working
1. Check that you're using `bun run dev:full` or `bun run dev:web`
2. Ensure you're accessing `http://localhost:5173`, not `3456`
3. Check browser console for WebSocket errors

### API calls failing
1. Verify backend is running on port 3456
2. Check `web/vite.config.ts` proxy configuration
3. Look at browser Network tab for error details

## Environment Variables

Create `.env.local` in project root:
```env
DEEPSEEK_API_KEY=your_key_here
PORT=3456
```

Frontend environment variables (in `web/.env.local`):
```env
VITE_API_URL=http://localhost:3456/api
```
