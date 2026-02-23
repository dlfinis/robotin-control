#!/bin/bash
# Script para ver logs en tiempo real

echo "📋 Mostrando logs de RoboRAG..."
echo "Presiona Ctrl+C para salir"
echo ""

if [ -f /tmp/roborag.log ]; then
    tail -f /tmp/roborag.log
else
    echo "❌ No se encontró el archivo de logs en /tmp/roborag.log"
    echo "El servidor puede no estar corriendo"
fi
