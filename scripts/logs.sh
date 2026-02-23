#!/bin/bash
# Ver logs en tiempo real

echo "📋 Logs de RoboRAG - Presiona Ctrl+C para salir"
echo "================================================"

if [ -f /tmp/roborag.log ]; then
    tail -n 50 -f /tmp/roborag.log
else
    echo "❌ No se encontró /tmp/roborag.log"
    exit 1
fi
