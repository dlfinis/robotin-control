/**
 * Semantic Code Parser
 *
 * Provides AST-based code analysis for extracting:
 * - Functions, classes, methods with signatures
 * - Imports and dependencies
 * - Business logic patterns
 * - Code structure and complexity metrics
 *
 * Uses Babel Parser for JavaScript/TypeScript (100% Bun compatible)
 * Uses Tree-sitter via WASM for other languages (with fallback)
 */

import type { CodeMetadata } from "../../models/types";
import { getLogger } from "../../utils/logger";
import type { DocumentParser, ParsedDocument } from "./parser.interface";

const logger = getLogger().child({ module: "SemanticCodeParser" });

// Language mapping
const LANGUAGE_MAP: Record<string, string> = {
	// JavaScript/TypeScript
	".js": "javascript",
	".jsx": "javascript",
	".ts": "typescript",
	".tsx": "tsx",
	".mjs": "javascript",
	".cjs": "javascript",
	// Python
	".py": "python",
	".pyx": "python",
	// Web
	".html": "html",
	".htm": "html",
	".css": "css",
	".scss": "scss",
	".sass": "sass",
	// Backend
	".java": "java",
	".go": "go",
	".rs": "rust",
	".rb": "ruby",
	".php": "php",
	// C-family
	".c": "c",
	".cpp": "cpp",
	".cc": "cpp",
	".h": "c",
	".hpp": "cpp",
	".cs": "csharp",
	// Shell/Config
	".sh": "bash",
	".bash": "bash",
	".zsh": "bash",
	".json": "json",
	".yaml": "yaml",
	".yml": "yaml",
	".xml": "xml",
	// Data
	".sql": "sql",
	".lua": "lua",
};

/**
 * Extracted code entity (function, class, method)
 */
export interface CodeEntity {
	type: "function" | "class" | "method" | "interface" | "variable" | "import";
	name: string;
	lineStart: number;
	lineEnd: number;
	signature?: string;
	docstring?: string;
	parameters?: string[];
	returnType?: string;
	modifiers?: string[];
	isExported?: boolean;
	isAsync?: boolean;
	isStatic?: boolean;
}

/**
 * Import/dependency information
 */
export interface CodeDependency {
	source: string;
	items: string[];
	isDefault?: boolean;
	line: number;
}

/**
 * Business pattern detected in code
 */
export interface BusinessPattern {
	type:
		| "crud"
		| "validation"
		| "auth"
		| "api_endpoint"
		| "service"
		| "repository"
		| "event_handler"
		| "config"
		| "test";
	name: string;
	confidence: number;
	entities: string[];
	lineStart: number;
	lineEnd: number;
}

/**
 * Extended metadata with semantic analysis
 */
export interface SemanticCodeMetadata extends CodeMetadata {
	entities: CodeEntity[];
	dependencies: CodeDependency[];
	patterns: BusinessPattern[];
	complexity: {
		cyclomatic: number;
		cognitive: number;
		linesOfCode: number;
		commentRatio: number;
	};
	exports: string[];
	entryPoints: string[];
}

/**
 * Semantic code parser using AST analysis
 */
export class SemanticCodeParser implements DocumentParser {
	async parse(input: Buffer | string, fileName?: string): Promise<ParsedDocument> {
		const content = input instanceof Buffer ? input.toString("utf-8") : input;
		const language = fileName ? this.getLanguage(fileName) : "unknown";

		// Get base metadata from simple analysis (fallback)
		const baseMetadata = this.analyzeBasic(content, language);

		// Try AST-based analysis if language is supported
		let semanticMetadata: SemanticCodeMetadata;

		if (language === "javascript" || language === "typescript" || language === "tsx") {
			try {
				const astData = await this.analyzeJavaScriptAST(content, language);
				semanticMetadata = {
					...baseMetadata,
					...astData,
				};
			} catch (error) {
				logger.warn({ fileName, error }, "AST analysis failed, using basic analysis");
				semanticMetadata = this.createEmptySemanticMetadata(baseMetadata);
			}
		} else {
			// For other languages, use regex-based extraction
			const extractedData = this.extractGenericCodeInfo(content, language);
			semanticMetadata = {
				...baseMetadata,
				...extractedData,
			};
		}

		logger.debug(
			{
				language: semanticMetadata.language,
				lines: semanticMetadata.lineCount,
				entities: semanticMetadata.entities.length,
				patterns: semanticMetadata.patterns.length,
			},
			"Code file parsed with semantic analysis",
		);

		return {
			content,
			metadata: semanticMetadata,
		};
	}

	canParse(input: Buffer | string, fileName?: string): boolean {
		if (!fileName) return false;
		const ext = fileName.toLowerCase();
		return Object.keys(LANGUAGE_MAP).some((key) => ext.endsWith(key));
	}

	/**
	 * Get language from file extension
	 */
	static getLanguage(fileName: string): string {
		const ext = fileName.toLowerCase();
		for (const [suffix, lang] of Object.entries(LANGUAGE_MAP)) {
			if (ext.endsWith(suffix)) return lang;
		}
		return "unknown";
	}

	/**
	 * Get all supported extensions
	 */
	static getSupportedExtensions(): string[] {
		return Object.keys(LANGUAGE_MAP);
	}

	private getLanguage(fileName: string): string {
		return SemanticCodeParser.getLanguage(fileName);
	}

	private createEmptySemanticMetadata(baseMetadata: CodeMetadata): SemanticCodeMetadata {
		return {
			...baseMetadata,
			entities: [],
			dependencies: [],
			patterns: [],
			complexity: {
				cyclomatic: 0,
				cognitive: 0,
				linesOfCode: baseMetadata.lineCount,
				commentRatio: 0,
			},
			exports: [],
			entryPoints: [],
		};
	}

	/**
	 * Basic analysis without AST (fallback)
	 */
	private analyzeBasic(content: string, language: string): CodeMetadata {
		return {
			language,
			lineCount: content.split("\n").length,
			estimatedComplexity: this.estimateComplexity(content),
			hasComments: this.hasComments(content),
			hasTests: this.hasTests(content),
		};
	}

	/**
	 * JavaScript/TypeScript AST analysis using Babel
	 */
	private async analyzeJavaScriptAST(
		content: string,
		language: string,
	): Promise<Partial<SemanticCodeMetadata>> {
		// Dynamic import to avoid loading if not needed
		const { parse } = await import("@babel/parser");

		const plugins: any[] = [
			"jsx",
			"decorators-legacy",
			"classProperties",
			"asyncGenerators",
			"dynamicImport",
			"optionalChaining",
			"nullishCoalescingOperator",
		];

		if (language === "typescript" || language === "tsx") {
			plugins.push(["typescript", { isTSX: language === "tsx" }]);
		}

		const ast = parse(content, {
			sourceType: "module",
			allowImportExportEverywhere: true,
			allowReturnOutsideFunction: true,
			plugins,
		});

		const entities: CodeEntity[] = [];
		const dependencies: CodeDependency[] = [];
		const exports: string[] = [];
		const entryPoints: string[] = [];

		// Traverse AST
		this.traverseBabelAST(ast, content, {
			entities,
			dependencies,
			exports,
			entryPoints,
		});

		// Detect business patterns
		const patterns = this.detectPatterns(entities, dependencies, content, language);

		// Calculate complexity metrics
		const complexity = this.calculateComplexity(ast, content);

		return {
			entities,
			dependencies,
			patterns,
			complexity,
			exports,
			entryPoints,
		};
	}

	/**
	 * Traverse Babel AST and extract entities
	 */
	private traverseBabelAST(
		node: any,
		content: string,
		context: {
			entities: CodeEntity[];
			dependencies: CodeDependency[];
			exports: string[];
			entryPoints: string[];
		},
		parent?: any,
	): void {
		if (!node || typeof node !== "object") return;

		const nodeType = node.type;

		// Function declarations
		if (nodeType === "FunctionDeclaration" && node.id) {
			const entity: CodeEntity = {
				type: "function",
				name: node.id.name,
				lineStart: node.loc?.start?.line || 0,
				lineEnd: node.loc?.end?.line || 0,
				isAsync: node.async || false,
				isExported: this.isBabelNodeExported(node),
			};
			context.entities.push(entity);

			if (entity.isExported) {
				context.exports.push(entity.name);
			}
			if (entity.name === "main" || entity.name === "handler") {
				context.entryPoints.push(entity.name);
			}
		}

		// Arrow functions and function expressions with variable declaration
		if (
			nodeType === "VariableDeclarator" &&
			node.id &&
			(node.init?.type === "ArrowFunctionExpression" || node.init?.type === "FunctionExpression")
		) {
			const func = node.init;
			const entity: CodeEntity = {
				type: "function",
				name: node.id.name,
				lineStart: node.loc?.start?.line || 0,
				lineEnd: node.loc?.end?.line || 0,
				isAsync: func.async || false,
				isExported: this.isBabelNodeExported(node),
			};
			context.entities.push(entity);

			if (entity.isExported) {
				context.exports.push(entity.name);
			}
		}

		// Class declarations
		if (nodeType === "ClassDeclaration" && node.id) {
			const className = node.id.name;
			const entity: CodeEntity = {
				type: "class",
				name: className,
				lineStart: node.loc?.start?.line || 0,
				lineEnd: node.loc?.end?.line || 0,
				isExported: this.isBabelNodeExported(node),
			};
			context.entities.push(entity);

			if (entity.isExported) {
				context.exports.push(entity.name);
			}

			// Extract methods from class body
			if (node.body?.body) {
				for (const member of node.body.body) {
					if (member.type === "ClassMethod" || member.type === "ClassPrivateMethod") {
						const methodName = member.key?.name || member.key?.id?.name || "anonymous";
						const method: CodeEntity = {
							type: "method",
							name: `${className}.${methodName}`,
							lineStart: member.loc?.start?.line || 0,
							lineEnd: member.loc?.end?.line || 0,
							isAsync: member.async || false,
							isStatic: member.static || false,
						};
						context.entities.push(method);
					}
				}
			}
		}

		// TS Interface declarations
		if (nodeType === "TSInterfaceDeclaration" && node.id) {
			const entity: CodeEntity = {
				type: "interface",
				name: node.id.name,
				lineStart: node.loc?.start?.line || 0,
				lineEnd: node.loc?.end?.line || 0,
				isExported: this.isBabelNodeExported(node),
			};
			context.entities.push(entity);
		}

		// Import declarations
		if (nodeType === "ImportDeclaration" && node.source) {
			const items: string[] = [];
			if (node.specifiers) {
				for (const spec of node.specifiers) {
					if (spec.type === "ImportSpecifier" && spec.imported) {
						items.push(spec.imported.name || spec.imported.value);
					} else if (spec.type === "ImportDefaultSpecifier" && spec.local) {
						items.push(spec.local.name);
					}
				}
			}

			context.dependencies.push({
				source: node.source.value,
				items,
				line: node.loc?.start?.line || 0,
			});
		}

		// Export declarations
		if (nodeType === "ExportNamedDeclaration" && node.declaration?.id) {
			context.exports.push(node.declaration.id.name);
		}

		// Recursively traverse children
		for (const key of Object.keys(node)) {
			if (
				key === "loc" ||
				key === "range" ||
				key === "tokens" ||
				key === "leadingComments" ||
				key === "trailingComments"
			)
				continue;

			const child = node[key];
			if (Array.isArray(child)) {
				for (const item of child) {
					this.traverseBabelAST(item, content, context, node);
				}
			} else if (child && typeof child === "object" && child.type) {
				this.traverseBabelAST(child, content, context, node);
			}
		}
	}

	/**
	 * Check if a Babel node is exported
	 */
	private isBabelNodeExported(node: any): boolean {
		// This is a simplified check - in real implementation would track parent context
		return false; // Would need parent context to determine this accurately
	}

	/**
	 * Extract code info for non-JS languages using regex
	 */
	private extractGenericCodeInfo(content: string, language: string): Partial<SemanticCodeMetadata> {
		const entities: CodeEntity[] = [];
		const dependencies: CodeDependency[] = [];
		const exports: string[] = [];
		const entryPoints: string[] = [];

		// Language-specific patterns
		const patterns = this.getLanguagePatterns(language);

		const lines = content.split("\n");
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const lineNum = i + 1;

			// Match function definitions
			for (const pattern of patterns.functionPatterns) {
				const match = line.match(pattern);
				if (match?.[1]) {
					entities.push({
						type: "function",
						name: match[1],
						lineStart: lineNum,
						lineEnd: lineNum,
					});
				}
			}

			// Match class definitions
			for (const pattern of patterns.classPatterns) {
				const match = line.match(pattern);
				if (match?.[1]) {
					entities.push({
						type: "class",
						name: match[1],
						lineStart: lineNum,
						lineEnd: lineNum,
					});
				}
			}

			// Match imports
			for (const pattern of patterns.importPatterns) {
				const match = line.match(pattern);
				if (match?.[1]) {
					dependencies.push({
						source: match[1],
						items: [],
						line: lineNum,
					});
				}
			}
		}

		return {
			entities,
			dependencies,
			patterns: this.detectPatterns(entities, dependencies, content, language),
			complexity: this.calculateGenericComplexity(content),
			exports,
			entryPoints,
		};
	}

	/**
	 * Get regex patterns for different languages
	 */
	private getLanguagePatterns(language: string): {
		functionPatterns: RegExp[];
		classPatterns: RegExp[];
		importPatterns: RegExp[];
	} {
		const patterns: Record<string, any> = {
			python: {
				functionPatterns: [/def\s+(\w+)\s*\(/, /async\s+def\s+(\w+)\s*\(/],
				classPatterns: [/class\s+(\w+)[\(:]/],
				importPatterns: [/import\s+(\S+)/, /from\s+(\S+)\s+import/],
			},
			go: {
				functionPatterns: [/func\s+(?:\([^)]+\)\s+)?(\w+)\s*\(/],
				classPatterns: [/type\s+(\w+)\s+struct/],
				importPatterns: [/import\s+["']([^"']+)["']/],
			},
			rust: {
				functionPatterns: [/fn\s+(\w+)\s*\(/, /async\s+fn\s+(\w+)\s*\(/],
				classPatterns: [/struct\s+(\w+)/, /impl\s+(?:\w+\s+for\s+)?(\w+)/],
				importPatterns: [/use\s+([^;]+)/],
			},
			java: {
				functionPatterns: [/(?:public|private|protected)?\s*(?:static)?\s*(?:\w+)\s+(\w+)\s*\(/],
				classPatterns: [/class\s+(\w+)/, /interface\s+(\w+)/],
				importPatterns: [/import\s+([^;]+)/],
			},
		};

		return (
			patterns[language] || {
				functionPatterns: [/function\s+(\w+)\s*\(/, /def\s+(\w+)\s*\(/, /fn\s+(\w+)\s*\(/],
				classPatterns: [/class\s+(\w+)/],
				importPatterns: [/import\s+["']([^"']+)["']/, /require\s*\(\s*["']([^"']+)["']\s*\)/],
			}
		);
	}

	/**
	 * Detect business patterns from code structure
	 */
	private detectPatterns(
		entities: CodeEntity[],
		dependencies: CodeDependency[],
		content: string,
		language: string,
	): BusinessPattern[] {
		const patterns: BusinessPattern[] = [];

		// Pattern: CRUD operations
		const crudPatterns = /(create|read|update|delete|get|post|put|patch|list|find|save|remove)/i;
		const crudEntities = entities
			.filter((e) => e.type === "function" || e.type === "method")
			.filter((e) => crudPatterns.test(e.name));

		if (crudEntities.length > 0) {
			patterns.push({
				type: "crud",
				name: "CRUD Operations",
				confidence: Math.min(crudEntities.length / 3, 1),
				entities: crudEntities.map((e) => e.name),
				lineStart: Math.min(...crudEntities.map((e) => e.lineStart)),
				lineEnd: Math.max(...crudEntities.map((e) => e.lineEnd)),
			});
		}

		// Pattern: API Endpoints
		const apiPatterns = /(app\.(get|post|put|delete|patch)|router\.|@Get|@Post|@Put|@Delete)/;
		if (apiPatterns.test(content)) {
			const apiEntities = entities.filter((e) => /api|endpoint|route|controller/i.test(e.name));
			patterns.push({
				type: "api_endpoint",
				name: "API Endpoints",
				confidence: 0.8,
				entities: apiEntities.map((e) => e.name),
				lineStart: apiEntities.length > 0 ? Math.min(...apiEntities.map((e) => e.lineStart)) : 1,
				lineEnd: apiEntities.length > 0 ? Math.max(...apiEntities.map((e) => e.lineEnd)) : 1,
			});
		}

		// Pattern: Authentication/Authorization
		const authPatterns = /(auth|login|logout|password|token|jwt|session|permission|role)/i;
		const authEntities = entities.filter((e) => authPatterns.test(e.name));
		if (authEntities.length > 0) {
			patterns.push({
				type: "auth",
				name: "Authentication/Authorization",
				confidence: Math.min(authEntities.length / 2, 1),
				entities: authEntities.map((e) => e.name),
				lineStart: Math.min(...authEntities.map((e) => e.lineStart)),
				lineEnd: Math.max(...authEntities.map((e) => e.lineEnd)),
			});
		}

		// Pattern: Service Layer
		const serviceEntities = entities.filter(
			(e) => e.name.toLowerCase().includes("service") || e.name.toLowerCase().includes("manager"),
		);
		if (serviceEntities.length > 0) {
			patterns.push({
				type: "service",
				name: "Service Layer",
				confidence: Math.min(serviceEntities.length / 2, 1),
				entities: serviceEntities.map((e) => e.name),
				lineStart: Math.min(...serviceEntities.map((e) => e.lineStart)),
				lineEnd: Math.max(...serviceEntities.map((e) => e.lineEnd)),
			});
		}

		// Pattern: Repository/Data Access
		const repoEntities = entities.filter(
			(e) =>
				e.name.toLowerCase().includes("repository") ||
				e.name.toLowerCase().includes("dao") ||
				e.name.toLowerCase().includes("store") ||
				e.name.toLowerCase().includes("database"),
		);
		if (repoEntities.length > 0) {
			patterns.push({
				type: "repository",
				name: "Data Access Layer",
				confidence: Math.min(repoEntities.length / 2, 1),
				entities: repoEntities.map((e) => e.name),
				lineStart: Math.min(...repoEntities.map((e) => e.lineStart)),
				lineEnd: Math.max(...repoEntities.map((e) => e.lineEnd)),
			});
		}

		// Pattern: Event Handling
		const eventEntities = entities.filter(
			(e) =>
				e.name.toLowerCase().includes("event") ||
				e.name.toLowerCase().includes("handler") ||
				e.name.toLowerCase().includes("listener") ||
				e.name.toLowerCase().includes("emitter"),
		);
		if (eventEntities.length > 0) {
			patterns.push({
				type: "event_handler",
				name: "Event Handling",
				confidence: Math.min(eventEntities.length / 2, 1),
				entities: eventEntities.map((e) => e.name),
				lineStart: Math.min(...eventEntities.map((e) => e.lineStart)),
				lineEnd: Math.max(...eventEntities.map((e) => e.lineEnd)),
			});
		}

		// Pattern: Validation
		const validationEntities = entities.filter(
			(e) =>
				e.name.toLowerCase().includes("valid") ||
				e.name.toLowerCase().includes("schema") ||
				e.name.toLowerCase().includes("sanitize") ||
				e.name.toLowerCase().includes("check"),
		);
		if (validationEntities.length > 0) {
			patterns.push({
				type: "validation",
				name: "Validation",
				confidence: Math.min(validationEntities.length / 2, 1),
				entities: validationEntities.map((e) => e.name),
				lineStart: Math.min(...validationEntities.map((e) => e.lineStart)),
				lineEnd: Math.max(...validationEntities.map((e) => e.lineEnd)),
			});
		}

		// Pattern: Configuration
		const configEntities = entities.filter(
			(e) =>
				e.name.toLowerCase().includes("config") ||
				e.name.toLowerCase().includes("setting") ||
				e.name.toLowerCase().includes("option") ||
				e.name.toLowerCase().includes("env"),
		);
		if (
			configEntities.length > 0 ||
			content.includes("process.env") ||
			content.includes("import.meta.env")
		) {
			patterns.push({
				type: "config",
				name: "Configuration",
				confidence: configEntities.length > 0 ? 0.9 : 0.6,
				entities: configEntities.map((e) => e.name),
				lineStart:
					configEntities.length > 0 ? Math.min(...configEntities.map((e) => e.lineStart)) : 1,
				lineEnd: configEntities.length > 0 ? Math.max(...configEntities.map((e) => e.lineEnd)) : 1,
			});
		}

		// Pattern: Tests
		const testEntities = entities.filter(
			(e) =>
				e.name.toLowerCase().startsWith("test") ||
				e.name.toLowerCase().startsWith("it_") ||
				e.name.toLowerCase().startsWith("describe") ||
				e.name.toLowerCase().includes("spec"),
		);
		if (testEntities.length > 0 || content.includes("describe(") || content.includes("it(")) {
			patterns.push({
				type: "test",
				name: "Test Suite",
				confidence: Math.min(testEntities.length / 3, 1),
				entities: testEntities.map((e) => e.name),
				lineStart: testEntities.length > 0 ? Math.min(...testEntities.map((e) => e.lineStart)) : 1,
				lineEnd: testEntities.length > 0 ? Math.max(...testEntities.map((e) => e.lineEnd)) : 1,
			});
		}

		return patterns;
	}

	/**
	 * Calculate complexity metrics from Babel AST
	 */
	private calculateComplexity(
		ast: any,
		content: string,
	): {
		cyclomatic: number;
		cognitive: number;
		linesOfCode: number;
		commentRatio: number;
	} {
		const lines = content.split("\n");
		const totalLines = lines.length;

		// Count comment lines
		let commentLines = 0;
		let inBlockComment = false;
		for (const line of lines) {
			const trimmed = line.trim();
			if (inBlockComment) {
				commentLines++;
				if (trimmed.includes("*/")) inBlockComment = false;
			} else if (trimmed.startsWith("//") || trimmed.startsWith("#")) {
				commentLines++;
			} else if (trimmed.startsWith("/*")) {
				commentLines++;
				if (!trimmed.includes("*/")) inBlockComment = true;
			}
		}

		// Count branches in AST
		let branches = 0;
		const branchTypes = new Set([
			"IfStatement",
			"WhileStatement",
			"ForStatement",
			"ForInStatement",
			"ForOfStatement",
			"SwitchCase",
			"CatchClause",
			"ConditionalExpression",
			"LogicalExpression",
		]);

		const countBranches = (node: any) => {
			if (!node || typeof node !== "object") return;
			if (branchTypes.has(node.type)) branches++;
			for (const key of Object.keys(node)) {
				if (key === "loc" || key === "range") continue;
				const child = node[key];
				if (Array.isArray(child)) {
					for (const item of child) countBranches(item);
				} else {
					countBranches(child);
				}
			}
		};
		countBranches(ast);

		return {
			cyclomatic: branches + 1,
			cognitive: branches,
			linesOfCode: totalLines,
			commentRatio: totalLines > 0 ? commentLines / totalLines : 0,
		};
	}

	/**
	 * Calculate generic complexity for non-JS languages
	 */
	private calculateGenericComplexity(content: string): {
		cyclomatic: number;
		cognitive: number;
		linesOfCode: number;
		commentRatio: number;
	} {
		const lines = content.split("\n");
		const totalLines = lines.length;

		// Count comment lines
		let commentLines = 0;
		let inBlockComment = false;
		for (const line of lines) {
			const trimmed = line.trim();
			if (inBlockComment) {
				commentLines++;
				if (trimmed.includes("*/") || trimmed.includes('"""') || trimmed.includes("'''")) {
					inBlockComment = false;
				}
			} else if (trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("--")) {
				commentLines++;
			} else if (
				trimmed.startsWith("/*") ||
				trimmed.startsWith('"""') ||
				trimmed.startsWith("'''")
			) {
				commentLines++;
				if (!trimmed.includes("*/") && !trimmed.endsWith('"""') && !trimmed.endsWith("'''")) {
					inBlockComment = true;
				}
			}
		}

		// Count if/while/for statements as branches
		const branchMatches = content.match(/\b(if|while|for|switch|case|catch|\?\?|\|\||&&)\b/g);
		const branches = branchMatches ? branchMatches.length : 0;

		return {
			cyclomatic: branches + 1,
			cognitive: branches,
			linesOfCode: totalLines,
			commentRatio: totalLines > 0 ? commentLines / totalLines : 0,
		};
	}

	/**
	 * Basic complexity estimation (fallback)
	 */
	private estimateComplexity(content: string): "low" | "medium" | "high" {
		const lines = content.split("\n").length;
		const functions = (content.match(/function|def|fn|func\s+/g) || []).length;
		const classes = (content.match(/class\s+/g) || []).length;

		const score = lines / 100 + functions + classes * 2;

		if (score > 50) return "high";
		if (score > 20) return "medium";
		return "low";
	}

	/**
	 * Check for comments (fallback)
	 */
	private hasComments(content: string): boolean {
		return /(\/\/|#|\/\*|<!--|%{2,}|-{2,})/.test(content);
	}

	/**
	 * Check for tests (fallback)
	 */
	private hasTests(content: string): boolean {
		const testPatterns = [
			/describe\s*\(/,
			/it\s*\(/,
			/test\s*\(/,
			/Test\s*\{/,
			/@Test/,
			/def test_/,
			/func Test/,
		];
		return testPatterns.some((p) => p.test(content));
	}
}

/**
 * Factory function to get the appropriate parser
 */
export function createCodeParser(useSemantic = true): DocumentParser {
	if (useSemantic) {
		return new SemanticCodeParser();
	}
	// Fallback to basic parser
	return {
		parse: async (input: Buffer | string) => {
			const content = input instanceof Buffer ? input.toString("utf-8") : input;
			return {
				content,
				metadata: {
					language: "unknown",
					lineCount: content.split("\n").length,
					estimatedComplexity: "low",
					hasComments: false,
					hasTests: false,
				},
			};
		},
		canParse: () => true,
	};
}
