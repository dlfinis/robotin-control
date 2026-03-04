# 🌐 Sprint 5: Interfaz Web

## Información General
| Campo | Valor |
|-------|-------|
| **Número** | 5 |
| **Nombre** | Interfaz Web |
| **Duración** | 1 semana |
| **Estado** | 📋 No iniciado |
| **Dependencia** | Sprint 4 completado |

---

## 🎯 Objetivo del Sprint
> Construir una interfaz web intuitiva que permita gestionar proyectos, documentos y conversar con Robotin de forma visual.

---

## 📦 Objetivos a Generar

### O1: API REST Completa
**Descripción**: Backend API que expone toda la funcionalidad del sistema para el frontend.

**Entregables**:
- [ ] Setup Elysia con TypeScript
- [ ] Endpoints de proyectos (CRUD)
- [ ] Endpoints de documentos (upload, list, delete)
- [ ] Endpoints de consulta (query, streaming)
- [ ] Endpoints de sesiones (crear, continuar, listar)
- [ ] Autenticación básica (si aplica)
- [ ] Documentación de API (OpenAPI/Swagger)

**Criterios de aceptación**:
- Todos los endpoints responden <500ms
- API cubre 100% de funcionalidad del CLI
- Documentación interactiva disponible
- Manejo de errores consistente

---

### O2: Dashboard de Proyecto
**Descripción**: Vista principal que muestra estado y métricas del proyecto activo.

**Entregables**:
- [ ] Layout principal con navegación
- [ ] Vista de proyecto (nombre, descripción, estadísticas)
- [ ] Lista de documentos cargados
- [ ] Indicadores de cobertura de conocimiento
- [ ] Alertas de gaps detectados
- [ ] Actividad reciente

**Criterios de aceptación**:
- Dashboard carga en <2s
- Estadísticas son actualizadas en tiempo real
- Documentos muestran estado de procesamiento
- Gaps son prominentes y accionables

---

### O3: Chat Interface
**Descripción**: Interfaz de chat con funcionalidades avanzadas de conversación.

**Entregables**:
- [ ] Componente de chat estilo conversación
- [ ] Renderizado de mensajes con formato (markdown)
- [ ] Visualización de fuentes inline (expandibles)
- [ ] Acciones rápidas en respuestas (botones contextuales)
- [ ] Historial de conversaciones navegable
- [ ] Modo macro/micro toggle
- [ ] Indicador de "pensando" / streaming

**Criterios de aceptación**:
- Chat es responsive y fluido
- Fuentes son verificables con un click
- Acciones rápidas funcionan sin recargar
- Historial persiste entre sesiones

---

### O4: Gestor de Documentos
**Descripción**: Interfaz para subir, visualizar y gestionar documentos del proyecto.

**Entregables**:
- [ ] Drag & drop para subir archivos
- [ ] Lista de documentos con filtros
- [ ] Preview de contenido procesado
- [ ] Indicador de progreso de procesamiento
- [ ] Eliminación y re-procesamiento
- [ ] Búsqueda de documentos

**Criterios de aceptación**:
- Upload soporta múltiples archivos
- Progreso de procesamiento es visible
- Preview muestra chunks y metadata
- Eliminación requiere confirmación

---

## 🔍 Qué se busca con este Sprint

### Objetivos de Aprendizaje
- Validar que la interfaz web mejora adopción vs CLI
- Medir performance de API con carga real
- Identificar qué visualizaciones son más útiles

### Riesgos a Mitigar
| Riesgo | Mitigación |
|--------|------------|
| Frontend complejo retrasa entrega | MVP sin auth, features esenciales solo |
| API no escala | Paginación, rate limiting, caching |
| UX confusa | Testing con usuarios, iteración rápida |

### Fundamentos para Sprints Siguientes
Este sprint establece:
- **Canal de uso principal**: Web como interfaz preferida
- **Visualización de datos**: Cómo presentar información compleja
- **Adopción**: Base para que usuarios reales usen el sistema

---

## 📊 Métricas de Éxito

| Métrica | Objetivo | Cómo medir |
|---------|----------|------------|
| Tiempo de carga inicial | <3s | Lighthouse / manual |
| Tiempo de respuesta API | <500ms P95 | Logs |
| Usabilidad | Setup sin manual | Testing con usuarios |
| Funcionalidad | Paridad con CLI | Checklist de features |

---

## 📝 Notas y Decisiones

### Decisiones técnicas pendientes
- [ ] Framework de UI (shadcn, Material, Tailwind puro)
- [ ] Estrategia de estado (React Query, Zustand, Context)
- [ ] Soporte de streaming de respuestas

### Aprendizajes acumulados
<!-- Se llena durante el sprint -->

### Bloqueos encontrados
<!-- Se llena durante el sprint -->

---

## 🔄 Handoff al Sprint 6

### Lo que se entrega al siguiente sprint
- API REST completa
- Dashboard funcional
- Chat interface operativo
- Gestor de documentos usable

### Dependencias para el Sprint 6
- Visualización de grafo necesita datos de relaciones
- Mejoras de UX dependen de feedback de este sprint

---

## 📅 Checklist de Cierre

- [ ] Todos los objetivos cumplen criterios de aceptación
- [ ] Tests pasan en CI/local limpio
- [ ] Documentación actualizada
- [ ] Demo de interfaz web completa
- [ ] Retrospectiva completada
- [ ] Plan del Sprint 6 refinado

---

*Última actualización: 2026-01-30*
*Versión: 1.0*
