#!/bin/bash
# Limpia puertos y reinicia el servidor

echo "🧹 Limpiando puertos..."

# Mata procesos en puertos 3456 (backend) y 5173 (frontend)
lsof -ti:3456 | xargs kill -9 2>/dev/null
lsof -ti:5173 | xargs kill -9 2>/dev/null
lsof -ti:5174 | xargs kill -9 2>/dev/null

# Mata cualquier proceso de bun relacionado
pkill -f "bun.*src/app/enhanced-app" 2>/dev/null
pkill -f "bun.*vite" 2>/dev/null

sleep 2

echo "✅ Puertos liberados"
echo ""
echo "🚀 Para iniciar el servidor:"
echo "  bun run dev:full"
echo ""
echo "O manualmente:"
echo "  Terminal 1: cd web && bun run dev"
echo "  Terminal 2: bun run dev"
