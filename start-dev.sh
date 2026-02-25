#!/bin/bash

# Prevent multiple cleanups
CLEANUP_DONE=0

echo "Starting RoboRAG Development Environment"
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Function to cleanup ports (run only once)
cleanup_ports() {
    if [ $CLEANUP_DONE -eq 1 ]; then
        return
    fi
    CLEANUP_DONE=1
    
    echo ""
    echo -e "${YELLOW}Cleaning up...${NC}"
    
    # Kill only our specific processes, not all browser-related processes
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    
    sleep 0.5
    
    # Kill processes on specific ports only
    lsof -ti:3456 | xargs kill -9 2>/dev/null
    lsof -ti:5173 | xargs kill -9 2>/dev/null
    
    # Kill only our specific bun processes
    pkill -f "bun run src/main.ts" 2>/dev/null
    pkill -f "bun run dev" 2>/dev/null
    
    echo -e "${GREEN}Servers stopped${NC}"
}

trap cleanup_ports INT TERM

echo -e "${BLUE}Step 1: Starting Backend Server...${NC}"
bun run src/main.ts > /tmp/roborag.log 2>&1 &
BACKEND_PID=$!
echo -e "${GREEN}Backend started on http://localhost:3456${NC}"
echo "Logs: tail -f /tmp/roborag.log"
echo ""

echo -e "${BLUE}Step 2: Starting Frontend Dev Server...${NC}"
cd web
bun run dev > /tmp/vite.log 2>&1 &
FRONTEND_PID=$!
echo -e "${GREEN}Frontend started on http://localhost:5173${NC}"
echo ""

echo -e "${YELLOW}Development servers running:${NC}"
echo "Frontend: http://localhost:5173"
echo "Backend:  http://localhost:3456"
echo ""
echo "Commands:"
echo "./scripts/logs.sh - View backend logs"
echo "tail -f /tmp/vite.log - View frontend logs"
echo ""
echo "Press Ctrl+C to stop both servers"
echo ""

wait

if [ $CLEANUP_DONE -eq 0 ]; then
    cleanup_ports
fi
