# Guía Completa de Validación - Alfrederix Fase 4

> **Versión:** 1.0  
> **Fecha:** 2026-03-25  
> **Propósito:** Validar inferencia semántica con documentos reales de finanzas

---

## 📁 Documentos Disponibles

| Documento | Páginas | Tamaño | Propósito | URL |
|-----------|---------|--------|-----------|-----|
| **Fundamentos de Inversiones** (Gitman & Joehnk) | 724 | 6.4 MB | Prueba completa extensiva | [Descargar](https://www.uv.mx/personal/clelanda/files/2016/03/Gitman-y-Joehnk-2009-Fundamentos-de-inversiones.pdf) |
| **La Sabiduría de las Finanzas** (Mihir Desai) | ~250 | 2.3 MB | Prueba complementaria | [Descargar](https://economicas.unsa.edu.ar/afinan/informacion_general/book/ebooks/Mihir%20Desai%20La%20sabiduria%20de%20las%20finanzas.pdf) |
| **Sample Finanzas** (Prueba) | 10 | ~30 KB | Validación rápida | `test-data/sample-finanzas-test.md` |

---

## ⚡ OPCIÓN A: Validación Rápida (5 minutos)

Para verificar que todo funciona **sin esperar la ingesta de documentos grandes**.

### Paso 1: Iniciar Servidor
```bash
cd /Users/diegofernando.leon/develop/main/robotin-control
bun run dev
```
Espera a ver: `🚀 Server running on http://localhost:3456`

### Paso 2: Crear Proyecto e Ingerir Documento de Prueba
```bash
# En otra terminal, crear proyecto
curl -X POST http://localhost:3456/api/projects \
  -H "Content-Type: application/json" \
  -d '{
    "id": "fundamentos-inversiones-validation",
    "name": "Fundamentos de Inversiones",
    "description": "Validación Fase 4"
  }'

# Ingerir el documento de prueba (archivo MD, se procesa como texto)
curl -X POST http://localhost:3456/api/upload \
  -F "file=@test-data/sample-finanzas-test.md" \
  -F "projectId=fundamentos-inversiones-validation"
```
⏱️ **Tiempo:** ~30 segundos

### Paso 3: Ejecutar Validación Rápida
```bash
bun test tests/e2e/validation/quick-validation.test.ts
```

**Resultado esperado:**
- ✅ Servidor responde
- ✅ Proyecto existe
- ✅ 3 queries responden con información relevante
- ✅ Al menos 1 conexión de conceptos detectada

---

## 🔬 OPCIÓN B: Prueba Completa (30-60 minutos)

Validación exhaustiva con **Fundamentos de Inversiones (724 páginas)**.

### Pre-requisitos
- [ ] Servidor funcionando (`bun run dev`)
- [ ] API keys configuradas (DeepSeek o OpenAI)
- [ ] Al menos 2GB de RAM disponible
- [ ] Conexión estable a internet

### Fase 1: Preparación (5 min)

#### 1.1 Verificar PDFs descargados
```bash
ls -lh test-data/*.pdf
# Deberías ver:
# fundamentos-de-inversiones.pdf (6.4M)
# la-sabiduria-de-las-finanzas.pdf (2.3M)
```

#### 1.2 Iniciar servidor
```bash
bun run dev
```

#### 1.3 Crear proyectos
```bash
# Proyecto 1: Fundamentos de Inversiones
curl -X POST http://localhost:3456/api/projects \
  -H "Content-Type: application/json" \
  -d '{
    "id": "fundamentos-inversiones-validation",
    "name": "Fundamentos de Inversiones - Gitman",
    "description": "Validación Fase 4 - Libro principal 724 páginas"
  }'

# Proyecto 2: La Sabiduría de las Finanzas (opcional, complementario)
curl -X POST http://localhost:3456/api/projects \
  -H "Content-Type: application/json" \
  -d '{
    "id": "sabiduria-finanzas-validation",
    "name": "La Sabiduría de las Finanzas - Desai",
    "description": "Validación Fase 4 - Complemento"
  }'
```

### Fase 2: Ingesta de Documentos (20-40 min)

#### 2.1 Ingerir PDF Principal (724 páginas)
```bash
curl -X POST http://localhost:3456/api/upload \
  -F "file=@test-data/fundamentos-de-inversiones.pdf" \
  -F "projectId=fundamentos-inversiones-validation"
```
⏱️ **Tiempo estimado:** 15-25 minutos

**Monitorear progreso:**
```bash
# Ver estado del documento
curl http://localhost:3456/api/projects/fundamentos-inversiones-validation/documents
```

#### 2.2 Ingerir PDF Complementario (opcional)
```bash
curl -X POST http://localhost:3456/api/upload \
  -F "file=@test-data/la-sabiduria-de-las-finanzas.pdf" \
  -F "projectId=sabiduria-finanzas-validation"
```
⏱️ **Tiempo estimado:** 5-10 minutos

### Fase 3: Ejecución de Validación (10 min)

#### 3.1 Validación Completa
```bash
export RUN_E2E_TESTS=true
export API_URL="http://localhost:3456"

# Ejecutar todos los tests de validación
bun test tests/e2e/validation/el-arte-de-vender.e2e.test.ts
```

#### 3.2 Benchmark Comparativo
```bash
# Comparar configuraciones
bun test tests/e2e/validation/el-arte-de-vender.e2e.test.ts --grep "Benchmark"
```

### Fase 4: Análisis de Resultados

El test generará automáticamente:
```
============================================================
📊 RESUMEN DE VALIDACIÓN - FASE 4
============================================================
Total queries: 10
Promedio score: X.X/5
Queries aceptables (≥3): X/10 (XX%)
Latencia promedio: XXXXms
============================================================
```

**Criterios de éxito:**
| Métrica | Mínimo | Óptimo |
|---------|--------|--------|
| Score promedio | ≥ 3.0/5 | ≥ 4.0/5 |
| Queries aceptables | ≥ 60% | ≥ 80% |
| Latencia | < 5000ms | < 3000ms |

---

## 📋 Casos de Prueba Detallados

### Caso 1: Conexión de Conceptos Básica
**Query:** "¿Qué es el riesgo en una inversión?"

**Conceptos esperados:**
- Definición de riesgo
- Variabilidad de retornos
- Incertidumbre

**Éxito:** Respuesta >100 palabras que defina claramente el concepto

---

### Caso 2: Relación Causal
**Query:** "¿Cómo se relacionan riesgo y retorno?"

**Conceptos a conectar:**
- Riesgo ↑ → Retorno esperado ↑
- Trade-off riesgo-retorno
- Compensación por riesgo

**Éxito:** Explica la relación directa, no solo lista definiciones separadas

---

### Caso 3: Construcción de Cartera
**Query:** "Explica el proceso completo de construcción de una cartera"

**Elementos esperados:**
1. Definición de objetivos
2. Asignación de activos
3. Selección de inversiones
4. Monitoreo
5. Rebalanceo

**Éxito:** Flujo secuencial completo, no fragmentos aislados

---

### Caso 4: Comparación de Análisis
**Query:** "¿Qué relación existe entre análisis técnico y análisis fundamental?"

**Conceptos a conectar:**
- Diferencias de enfoque
- Complementariedad
- Casos de uso distintos

**Éxito:** Muestra cómo se complementan, no solo diferencias

---

### Caso 5: Aplicación Práctica
**Query:** "Tengo $50,000 para invertir a 5 años con tolerancia moderada al riesgo. ¿Qué estrategia recomiendas?"

**Elementos esperados:**
- Asignación específica (% renta variable/fija)
- Justificación basada en horizonte temporal
- Consideración del perfil de riesgo

**Éxito:** Recomendación personalizada, no genérica

---

### Caso 6: Síntesis de Estrategias
**Query:** "Resume las 5 estrategias de inversión más importantes"

**Éxito:** Síntesis coherente de múltiples capítulos, no lista desordenada

---

### Caso 7: Análisis de Bonos
**Query:** "¿Cómo influyen las tasas de interés en el valor de los bonos?"

**Concepto clave:** Relación inversa

**Éxito:** Explica el mecanismo de la relación inversa, no solo menciona que existe

---

### Caso 8: Diversificación
**Query:** "¿Qué dice el autor sobre la importancia de la diversificación?"

**Elementos:**
- Argumentos a favor
- Tipos de riesgo que reduce
- Beneficios

---

### Caso 9: CAPM
**Query:** "¿Cómo aplicarías el modelo CAPM para evaluar una acción?"

**Éxito:** Explicación práctica paso a paso

---

### Caso 10: Caso Complejo
**Query:** "¿Cuáles son las limitaciones del análisis técnico?"

**Éxito:** Análisis crítico fundamentado, no solo lista

---

## 🔧 Troubleshooting

### Error: "Project not found"
```bash
# Verificar que el proyecto existe
curl http://localhost:3456/api/projects

# Si no existe, crearlo:
curl -X POST http://localhost:3456/api/projects \
  -H "Content-Type: application/json" \
  -d '{"id":"fundamentos-inversiones-validation","name":"Fundamentos"}'
```

### Error: "No indexed documents"
```bash
# Verificar estado de documentos
curl http://localhost:3456/api/projects/fundamentos-inversiones-validation/documents

# Si está "processing", esperar
# Si está "error", reintentar ingesta
```

### Error: "API key not configured"
```bash
# Verificar .env.test
cat .env.test | grep -E "DEEPSEEK|AI_PROVIDER"

# O exportar directamente:
export DEEPSEEK_API_KEY="sk-..."
```

### Timeout en tests
```bash
# Aumentar timeout
bun test tests/e2e/validation/ --timeout 60000
```

---

## 📊 Interpretación de Resultados

### Score por Query (1-5)
| Score | Significado |
|-------|-------------|
| 5 | Excelente - Conecta todos los conceptos con profundidad |
| 4 | Buena - Conecta conceptos principales |
| 3 | Aceptable - Menciona conceptos pero conexiones superficiales |
| 2 | Insuficiente - Conceptos aislados |
| 1 | Deficiente - No responde adecuadamente |

### Métricas Globales

**Tasa de Éxito = Queries con score ≥ 3 / Total queries**

| Tasa | Interpretación |
|------|----------------|
| ≥ 80% | 🎉 **FASE 4 VALIDADA** - Listo para producción |
| 60-79% | ⚠️ Aceptable - Ajustes menores recomendados |
| < 60% | ❌ No validada - Requiere trabajo significativo |

---

## ✅ Checklist Post-Validación

Después de ejecutar la validación:

- [ ] Todos los PDFs indexados correctamente
- [ ] 10 queries ejecutadas con scores documentados
- [ ] Benchmark comparativo completado
- [ ] Configuración óptima identificada (minimal/balanced/full)
- [ ] Reporte de resultados guardado en `docs/validation/RESULTADOS.md`
- [ ] Métricas de latencia y costo registradas
- [ ] Issues identificados (si los hay) documentados

---

## 🚀 Siguiente Paso Después de Validación

Si la validación es exitosa (≥80% de queries aceptables):

1. **Documentar configuración óptima** en `docs/validation/CONFIGURACION-OPTIMA.md`
2. **Preparar demo** para stakeholders
3. **Planear Fase 5:** Producción y Deployment

---

## 📞 Soporte

Si encuentras problemas:
1. Revisar logs: `logs/validation-*.log`
2. Verificar estado del sistema: `bun run health-check`
3. Consultar documentación: `docs/validation/README.md`

---

**Documento creado:** 2026-03-25  
**Última actualización:** 2026-03-25  
**Versión:** 1.0
