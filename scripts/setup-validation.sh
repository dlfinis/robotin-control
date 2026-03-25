#!/bin/bash
#
# Setup de Fase 4: Prepara todo para validación con Fundamentos de Inversiones
#

set -e

echo "🚀 Fase 4 Setup: Fundamentos de Inversiones (724 páginas)"
echo "==========================================================="
echo ""

# Colores
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# Verificar directorio
if [ ! -f "package.json" ]; then
    echo -e "${RED}Error: Ejecutar desde raíz del proyecto${NC}"
    exit 1
fi

# Variables
PDF_PATH="test-data/fundamentos-de-inversiones.pdf"
PROJECT_ID="fundamentos-inversiones-validation"
PROJECT_NAME="Fundamentos de Inversiones - Validación Fase 4"

# 1. Verificar PDF
echo "📄 Paso 1: Verificando PDF..."
if [ ! -f "$PDF_PATH" ]; then
    echo -e "${RED}PDF no encontrado en $PDF_PATH${NC}"
    echo "Descargando..."
    curl -L -o "$PDF_PATH" "https://www.uv.mx/personal/clelanda/files/2016/03/Gitman-y-Joehnk-2009-Fundamentos-de-inversiones.pdf" --max-time 120
fi

PDF_SIZE=$(du -h "$PDF_PATH" | cut -f1)
echo -e "${GREEN}✓ PDF listo: $PDF_SIZE${NC}"

# 2. Verificar base de datos
echo ""
echo "🗄️  Paso 2: Verificando base de datos..."
if [ ! -f "data/robotin.db" ]; then
    echo "Inicializando base de datos..."
    mkdir -p data
fi
echo -e "${GREEN}✓ Base de datos lista${NC}"

# 3. Crear proyecto en el sistema
echo ""
echo "📁 Paso 3: Configurando proyecto..."

# Crear script temporal para verificar/crear proyecto
cat > /tmp/setup-project.ts << 'EOF'
import { getMetadataStore } from "@/core/storage/metadata.store";

const PROJECT_ID = "fundamentos-inversiones-validation";
const PROJECT_NAME = "Fundamentos de Inversiones - Validación Fase 4";

const store = getMetadataStore();

// Listar proyectos existentes
const projects = store.listProjects();
const exists = projects.some(p => p.id === PROJECT_ID);

if (exists) {
    console.log(`✓ Proyecto ${PROJECT_ID} ya existe`);
    process.exit(0);
}

// Crear proyecto
store.createProject({
    id: PROJECT_ID,
    name: PROJECT_NAME,
    description: "Proyecto para validación Fase 4 con Gitman & Joehnk - Fundamentos de Inversiones (724 páginas)",
    createdAt: new Date(),
    updatedAt: new Date(),
});

console.log(`✓ Proyecto ${PROJECT_ID} creado`);
EOF

bun run /tmp/setup-project.ts
echo -e "${GREEN}✓ Proyecto configurado${NC}"

# 4. Verificar ingesta del PDF
echo ""
echo "📥 Paso 4: Verificando ingesta del PDF..."

cat > /tmp/check-documents.ts << 'EOF'
import { getMetadataStore } from "@/core/storage/metadata.store";

const PROJECT_ID = "fundamentos-inversiones-validation";
const store = getMetadataStore();

try {
    const documents = store.getDocumentsByProject(PROJECT_ID);
    
    if (documents.length === 0) {
        console.log("⚠️  No hay documentos en el proyecto");
        console.log("   El PDF necesita ser ingerido");
        process.exit(1);
    }
    
    console.log(`✓ ${documents.length} documento(s) encontrado(s):`);
    for (const doc of documents) {
        console.log(`   - ${doc.name} (${doc.status})`);
    }
    
    const indexed = documents.filter(d => d.status === "indexed").length;
    if (indexed === 0) {
        console.log("⚠️  Ningún documento está indexado todavía");
        process.exit(1);
    }
    
    console.log(`✓ ${indexed} documento(s) indexado(s)`);
} catch (error) {
    console.log("⚠️  Error verificando documentos:", error);
    process.exit(1);
}
EOF

if bun run /tmp/check-documents.ts 2>/dev/null; then
    echo -e "${GREEN}✓ Documentos listos${NC}"
else
    echo ""
    echo -e "${YELLOW}⚠️  El PDF necesita ser ingerido${NC}"
    echo ""
    echo "Para ingerir el PDF, ejecuta:"
    echo "  bun run cli upload \"$PDF_PATH\" --project $PROJECT_ID"
    echo ""
    read -p "¿Deseas ingerir el PDF ahora? (y/N) " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "Ingestando PDF (esto puede tomar varios minutos para 724 páginas)..."
        bun run cli upload "$PDF_PATH" --project "$PROJECT_ID"
    else
        echo -e "${YELLOW}⚠️  La validación no puede continuar sin el PDF indexado${NC}"
        exit 1
    fi
fi

# 5. Resumen
echo ""
echo "========================================================"
echo -e "${GREEN}✅ Setup completado${NC}"
echo "========================================================"
echo ""
echo "Proyecto: $PROJECT_ID"
echo "PDF: fundamentos-de-inversiones.pdf (724 páginas)"
echo ""
echo "Para ejecutar la validación:"
echo "  1. ./scripts/run-validation.sh"
echo "  2. Seleccionar opción 1 (Validación completa)"
echo ""
echo "O directamente:"
echo "  export RUN_E2E_TESTS=true"
echo "  bun test tests/e2e/validation/el-arte-de-vender.e2e.test.ts"
echo ""
