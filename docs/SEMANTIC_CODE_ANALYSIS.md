# Análisis Semántico de Código

## Resumen

Se ha implementado un parser de código semántico que proporciona análisis AST (Abstract Syntax Tree) para múltiples lenguajes de programación.

## Tecnología

### Parser Principal: Babel Parser (@babel/parser)

- **100% compatible con Bun**: Funciona sin problemas en el runtime Bun
- **Soporte completo**: JavaScript, TypeScript, JSX, TSX
- **Plugins extensibles**: Decorators, class properties, async generators, etc.
- **Estable y maduro**: Usado por millones de proyectos

### Para otros lenguajes

- **Python, Go, Rust, Java, etc.**: Análisis basado en regex con patrones específicos
- **Extensible**: Fácil agregar nuevos lenguajes

## Características

### Parser Semántico (`SemanticCodeParser`)

- **Análisis AST**: Extrae estructura real del código (funciones, clases, métodos)
- **Detección de patrones**: Identifica patrones de negocio (CRUD, API, Auth, etc.)
- **Métricas de complejidad**: Calcula complejidad ciclomática y cognitiva
- **Análisis de dependencias**: Extrae imports y dependencias
- **Soporte multi-lenguaje**: TypeScript, JavaScript, Python, Go, Rust, Java, C/C++, C#, Ruby, Bash, JSON, YAML

### Metadatos Extendidos

```typescript
interface CodeMetadata {
  // Básicos (siempre disponibles)
  language: string;
  lineCount: number;
  estimatedComplexity: "low" | "medium" | "high";
  hasComments: boolean;
  hasTests: boolean;
  
  // Semánticos (cuando AST está disponible)
  entities?: CodeEntity[];        // Funciones, clases, métodos
  dependencies?: CodeDependency[]; // Imports
  patterns?: BusinessPattern[];    // Patrones detectados
  complexity?: {
    cyclomatic: number;
    cognitive: number;
    linesOfCode: number;
    commentRatio: number;
  };
  exports?: string[];
  entryPoints?: string[];
}
```

## Patrones Detectados

| Patrón | Descripción | Indicadores |
|--------|-------------|-------------|
| `crud` | Operaciones CRUD | create, read, update, delete, get, post, put, patch |
| `api_endpoint` | Endpoints API | app.get, app.post, router, @Get, @Post |
| `auth` | Autenticación | auth, login, logout, token, jwt, session |
| `service` | Capa de servicio | Service, Manager en nombres |
| `repository` | Acceso a datos | Repository, DAO, Store, Database |
| `event_handler` | Manejo de eventos | Event, Handler, Listener, Emitter |
| `validation` | Validación | Valid, Schema, Sanitize, Check |
| `config` | Configuración | Config, Setting, process.env |
| `test` | Tests | describe, it, test, spec |

## Uso

```typescript
import { SemanticCodeParser } from "./src/core/parser/semantic-code.parser";

const parser = new SemanticCodeParser();
const result = await parser.parse(codeContent, "file.ts");

// Acceder a entidades
console.log(result.metadata.entities);
// [
//   { type: "class", name: "QueryEngine", lineStart: 10, lineEnd: 100 },
//   { type: "method", name: "QueryEngine.query", lineStart: 20, lineEnd: 50, isAsync: true }
// ]

// Ver patrones detectados
console.log(result.metadata.patterns);
// [
//   { type: "crud", name: "CRUD Operations", confidence: 0.8, entities: [...] }
// ]

// Métricas de complejidad
console.log(result.metadata.complexity);
// { cyclomatic: 15, cognitive: 14, linesOfCode: 412, commentRatio: 0.28 }
```

## Integración con ParserFactory

El `ParserFactory` usa automáticamente el `SemanticCodeParser` para archivos de código:

```typescript
const { parser, type } = ParserFactory.detectParser(content, "file.ts");
// parser será SemanticCodeParser
// type será "code"
```

## Dependencias

```json
{
  "@babel/parser": "^7.29.0",
  "@babel/types": "^7.29.0",
  "@babel/traverse": "^7.29.0",
  "@babel/generator": "^7.29.1"
}
```

## Por qué Babel en lugar de Tree-sitter

| Característica | Babel Parser | Tree-sitter |
|----------------|--------------|-------------|
| **Compatibilidad Bun** | ✅ 100% | ⚠️ Requiere WASM o nativo |
| **Setup** | ✅ npm install | ⚠️ Descargar binarios WASM |
| **JS/TS Support** | ✅ Excelente | ✅ Bueno |
| **Otros lenguajes** | ⚠️ Regex-based | ✅ Nativo |
| **Velocidad** | ✅ Rápido | ✅ Muy rápido |
| **Memoria** | ✅ Baja | ⚠️ Media-Alta |

**Decisión**: Babel para JS/TS (nuestro 80% de casos de uso) + regex para otros lenguajes.

## Tests

```bash
# Ejecutar tests del parser semántico
bun test tests/unit/parser/semantic-code.parser.test.ts
```

## Ejemplo de Salida

```
📊 Metadatos Básicos:
  Lenguaje: typescript
  Líneas: 412
  Complejidad estimada: low

📦 Entidades encontradas:
  - interface: QueryOptions (líneas 26-48)
  - class: QueryEngine (líneas 119-391)
  - method: QueryEngine.query (líneas 135-183) [async]
  - function: getQueryEngine (líneas 399-404)

🔗 Dependencias:
  - ../../models/types
    └─ ProjectId
  - ../../utils/logger
    └─ getLogger

🎯 Patrones detectados:
  - CRUD Operations (crud) - Confianza: 66.7%
  - Configuration (config) - Confianza: 90.0%

📈 Métricas de Complejidad:
  - Complejidad ciclomática: 15
  - Complejidad cognitiva: 14
  - Ratio de comentarios: 28.2%
```

## Próximos Pasos

1. Implementar chunking semántico basado en AST (funciones/clases como unidades)
2. Extraer embeddings de código usando modelos específicos (codebert, etc.)
3. Conectar con el sistema de retrieval para búsqueda semántica de código
4. Implementar detección de relaciones entre archivos (import graphs)
