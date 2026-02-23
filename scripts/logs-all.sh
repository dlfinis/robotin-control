#!/bin/bash
# Ver logs de backend y frontend

echo "📋 Logs de RoboRAG"
echo "=================="
echo "Backend: /tmp/roborag.log"
echo "Frontend: /tmp/vite.log"
echo ""

if [ "$1" = "backend" ]; then
    tail -f /tmp/roborag.log
elif [ "$1" = "frontend" ]; then
    tail -f /tmp/vite.log
else
    echo "Uso: ./scripts/logs-all.sh [backend|frontend]"
    echo ""
    echo "Mostrando ambos logs (backend en verde, frontend en azul):"
    echo ""
    
    # Mostrar ambos logs con colores
    tail -f /tmp/roborag.log | sed 's/^/[BACKEND] /' &
    tail -f /tmp/vite.log | sed 's/^/[FRONTEND] /' &
    wait
fi
