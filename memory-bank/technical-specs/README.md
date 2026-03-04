# 📐 Especificaciones Técnicas - Robotin Control

Este directorio contiene las especificaciones técnicas detalladas del sistema.

## Especificaciones Disponibles

| Documento | Descripción |
|-----------|-------------|
| [tech-stack.md](./tech-stack.md) | Stack tecnológico completo con justificaciones |
| [data-models.md](./data-models.md) | Modelos de datos, esquemas SQL y tipos TypeScript |
| [api-contract.md](./api-contract.md) | Contrato de API REST (endpoints, request/response) |
| [cli-spec.md](./cli-spec.md) | Especificación completa de la interfaz de línea de comandos |

## Cómo usar estas especificaciones

### Durante el desarrollo
1. **Antes de implementar un módulo**: Revisar la especificación correspondiente
2. **Durante la implementación**: Referencia rápida de tipos y contratos
3. **En code reviews**: Validar contra las especificaciones

### Durante el diseño
1. **Evaluar cambios**: Impacto en modelo de datos, API, CLI
2. **Nuevos features**: Extender especificaciones antes de código
3. **Refactoring**: Mantener coherencia con especificaciones

## Convenciones

### Versionado
- Cada especificación tiene versión
- Cambios mayores = nueva versión
- Historial de cambios en cada archivo

### Estados
- 🟢 Estable: Lista para implementación
- 🟡 Borrador: Sujeta a cambios
- 🔴 Obsoleta: No usar, reemplazada

### Formato
- Markdown con código ejecutable donde aplique
- Diagramas en ASCII o Mermaid
- Ejemplos de código TypeScript

---

*Estas especificaciones son el contrato técnico del sistema. Cualquier desviación debe ser documentada y justificada.*
