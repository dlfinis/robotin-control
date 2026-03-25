#!/bin/bash
#
# Script para ejecutar Fase 4: Validación con Datos Reales
#

set -e

echo "🚀 Alfrederix - Fase 4: Validación con Datos Reales"
echo "======================================================"
echo ""

# Colores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Verificar que estamos en el directorio correcto
if [ ! -f "package.json" ]; then
    echo -e "${RED}Error: Debes correr este script desde la raíz del proyecto${NC}"
    exit 1
fi

# Verificar dependencias
echo "📦 Verificando dependencias..."
if ! command -v bun &> /dev/null; then
    echo -e "${RED}Error: Bun no está instalado${NC}"
    exit 1
fi

# Verificar variables de entorno
echo "🔧 Verificando configuración..."
if [ ! -f ".env.test" ]; then
    echo -e "${YELLOW}⚠️  .env.test no encontrado, usando .env.local${NC}"
fi

# Verificar que el PDF existe
PDF_PATH="${TEST_PDF_PATH:-./test-data/El Arte de Vender.pdf}"
if [ ! -f "$PDF_PATH" ]; then
    echo -e "${YELLOW}⚠️  PDF no encontrado en: $PDF_PATH${NC}"
    echo "   Asegúrate de tener el PDF en la ubicación correcta"
    echo "   o configura TEST_PDF_PATH con la ruta correcta"
    echo ""
    read -p "¿Deseas continuar sin el PDF? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Crear directorio de test-data si no existe
mkdir -p test-data

echo ""
echo "📋 Opciones de validación:"
echo "  1) Validación completa (10 queries, ~5 min)"
echo "  2) Benchmark comparativo (4 queries × 3 configs, ~3 min)"
echo "  3) Query específica (prueba rápida)"
echo "  4) Ver documento de plan"
echo ""
read -p "Selecciona una opción (1-4): " OPTION

case $OPTION in
    1)
        echo ""
        echo "🧪 Ejecutando validación completa..."
        echo "===================================="
        export RUN_E2E_TESTS=true
        export TEST_PDF_PATH="$PDF_PATH"
        bun test tests/e2e/validation/el-arte-de-vender.e2e.test.ts --grep "Validación de Inferencia Semántica"
        ;;
    2)
        echo ""
        echo "⚖️  Ejecutando benchmark comparativo..."
        echo "======================================="
        export RUN_E2E_TESTS=true
        export TEST_PDF_PATH="$PDF_PATH"
        bun test tests/e2e/validation/el-arte-de-vender.e2e.test.ts --grep "Benchmark Comparativo"
        ;;
    3)
        echo ""
        echo "🔍 Query específica:"
        echo "  1) Conexión de conceptos: '¿Cómo se relaciona la prospección con el cierre?'"
        echo "  2) Síntesis: 'Resume los 5 principios más importantes'"
        echo "  3) Aplicación: '¿Cómo venderías Bitcoin usando los principios?'"
        echo ""
        read -p "Selecciona query (1-3): " QUERY_OPTION
        
        case $QUERY_OPTION in
            1) QUERY="¿Cómo se relaciona la prospección con el cierre de ventas?" ;;
            2) QUERY="Resume los 5 principios más importantes para vender" ;;
            3) QUERY="¿Cómo venderías Bitcoin usando los principios de este libro?" ;;
            *) echo -e "${RED}Opción inválida${NC}"; exit 1 ;;
        esac
        
        echo ""
        echo "📝 Query: $QUERY"
        echo "🎯 Configuración: balanced"
        echo ""
        
        # Crear script temporal
        cat > /tmp/quick-test.ts << 'EOF'
import { getQueryEngine } from "@/core/query";
import { initializeFeatureFlags } from "@/core/settings/feature-flags";

const query = process.env.QUERY;
const projectId = process.env.PROJECT_ID || "el-arte-de-vender-validation";

if (!query) {
    console.error("QUERY no especificado");
    process.exit(1);
}

initializeFeatureFlags("balanced");
const engine = getQueryEngine();

console.log("⏳ Procesando query...\n");
const startTime = Date.now();

const result = await engine.query(query, {
    projectId,
    includeSources: true,
});

const latency = Date.now() - startTime;

console.log("=".repeat(60));
console.log("📊 RESULTADO");
console.log("=".repeat(60));
console.log(`\n✅ Éxito: ${result.success}`);
console.log(`⏱️  Latencia: ${latency}ms`);
console.log(`📄 Chunks usados: ${result.metadata.chunksRetrieved}`);
console.log(`🧠 Sequential thinking: ${result.metadata.usedSequentialThinking ? 'Sí' : 'No'}`);
console.log("\n💬 RESPUESTA:\n");
console.log(result.answer);
console.log("\n" + "=".repeat(60));
EOF
        
        export QUERY
        bun run /tmp/quick-test.ts
        rm /tmp/quick-test.ts
        ;;
    4)
        echo ""
        echo "📖 Abriendo documento de plan..."
        if command -v cat &> /dev/null; then
            cat docs/validation/FASE-4-PLAN.md
        else
            echo "Ver docs/validation/FASE-4-PLAN.md"
        fi
        ;;
    *)
        echo -e "${RED}Opción inválida${NC}"
        exit 1
        ;;
esac

echo ""
echo "✅ Validación completada"
echo ""
echo "📁 Resultados guardados en:"
echo "   - docs/validation/RESULTADOS.md (próximamente)"
echo "   - tests/e2e/validation/outputs/ (próximamente)"
echo ""
