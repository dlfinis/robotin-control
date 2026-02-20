#!/bin/bash

echo "🚀 Starting RoboRAG Development Environment"
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}Step 1: Starting Backend Server...${NC}"
bun run src/app/enhanced-app.ts &
BACKEND_PID=$!
echo -e "${GREEN}✓ Backend started on http://localhost:3456${NC}"
echo ""

echo -e "${BLUE}Step 2: Starting Frontend Dev Server...${NC}"
cd web
bun run dev &
FRONTEND_PID=$!
echo -e "${GREEN}✓ Frontend started on http://localhost:5173${NC}"
echo ""

echo -e "${YELLOW}Development servers running:${NC}"
echo "  - Frontend (Vite HMR): http://localhost:5173"
echo "  - Backend API:         http://localhost:3456"
echo ""
echo "Features:"
echo "  ✓ Auto-reload on file changes"
echo "  ✓ Hot Module Replacement (HMR)"
echo "  ✓ Proxy API calls to backend"
echo ""
echo "Press Ctrl+C to stop both servers"
echo ""

# Wait for interrupt
trap "kill $BACKEND_PID $FRONTEND_PID; exit" INT
wait
