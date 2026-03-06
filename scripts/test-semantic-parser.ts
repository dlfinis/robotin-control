#!/usr/bin/env bun
/**
 * Script para probar el parser semántico de código
 * Ejemplo: bun run scripts/test-semantic-parser.ts src/core/query/query-engine.ts
 */

import { SemanticCodeParser } from "../src/core/parser/semantic-code.parser";
import { readFileSync } from "fs";

async function main() {
	const filePath = process.argv[2];
	
	if (!filePath) {
		console.log("Uso: bun run scripts/test-semantic-parser.ts <ruta-al-archivo>");
		console.log("Ejemplo: bun run scripts/test-semantic-parser.ts src/core/query/query-engine.ts");
		process.exit(1);
	}

	console.log(`\n🔍 Analizando: ${filePath}\n`);
	
	try {
		const content = readFileSync(filePath, "utf-8");
		const parser = new SemanticCodeParser();
		const result = await parser.parse(content, filePath);
		
		const metadata = result.metadata as any;
		
		console.log("📊 Metadatos Básicos:");
		console.log(`  Lenguaje: ${metadata.language}`);
		console.log(`  Líneas: ${metadata.lineCount}`);
		console.log(`  Complejidad estimada: ${metadata.estimatedComplexity}`);
		console.log(`  Tiene comentarios: ${metadata.hasComments}`);
		console.log(`  Tiene tests: ${metadata.hasTests}`);
		
		console.log("\n📦 Entidades encontradas:");
		if (metadata.entities?.length > 0) {
			for (const entity of metadata.entities.slice(0, 10)) {
				console.log(`  - ${entity.type}: ${entity.name} (líneas ${entity.lineStart}-${entity.lineEnd})`);
				if (entity.isExported) console.log(`    └─ exportado`);
				if (entity.isAsync) console.log(`    └─ async`);
			}
			if (metadata.entities.length > 10) {
				console.log(`  ... y ${metadata.entities.length - 10} más`);
			}
		} else {
			console.log("  (No se encontraron entidades - Tree-sitter puede no estar disponible)");
		}
		
		console.log("\n🔗 Dependencias:");
		if (metadata.dependencies?.length > 0) {
			for (const dep of metadata.dependencies.slice(0, 5)) {
				console.log(`  - ${dep.source}`);
				if (dep.items?.length > 0) {
					console.log(`    └─ ${dep.items.join(", ")}`);
				}
			}
			if (metadata.dependencies.length > 5) {
				console.log(`  ... y ${metadata.dependencies.length - 5} más`);
			}
		} else {
			console.log("  (No se encontraron dependencias)");
		}
		
		console.log("\n🎯 Patrones detectados:");
		if (metadata.patterns?.length > 0) {
			for (const pattern of metadata.patterns) {
				console.log(`  - ${pattern.name} (${pattern.type})`);
				console.log(`    └─ Confianza: ${(pattern.confidence * 100).toFixed(1)}%`);
				console.log(`    └─ Entidades: ${pattern.entities.slice(0, 5).join(", ")}${pattern.entities.length > 5 ? "..." : ""}`);
			}
		} else {
			console.log("  (No se detectaron patrones)");
		}
		
		console.log("\n📈 Métricas de Complejidad:");
		if (metadata.complexity) {
			console.log(`  - Complejidad ciclomática: ${metadata.complexity.cyclomatic}`);
			console.log(`  - Complejidad cognitiva: ${metadata.complexity.cognitive}`);
			console.log(`  - Líneas de código: ${metadata.complexity.linesOfCode}`);
			console.log(`  - Ratio de comentarios: ${(metadata.complexity.commentRatio * 100).toFixed(1)}%`);
		}
		
		console.log("\n📤 Exports:");
		if (metadata.exports?.length > 0) {
			for (const exp of metadata.exports) {
				console.log(`  - ${exp}`);
			}
		} else {
			console.log("  (No se encontraron exports)");
		}
		
		console.log("\n🚪 Entry Points:");
		if (metadata.entryPoints?.length > 0) {
			for (const ep of metadata.entryPoints) {
				console.log(`  - ${ep}`);
			}
		} else {
			console.log("  (No se encontraron entry points)");
		}
		
		console.log("\n✅ Análisis completado\n");
		
	} catch (error) {
		console.error("❌ Error:", error);
		process.exit(1);
	}
}

main();
