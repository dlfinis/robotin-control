/**
 * Contratos para el sistema de parsing
 * Basado en principios SOLID - ISP (Interface Segregation Principle)
 */

import type { DocumentType } from "../../models/types";

export interface IParser {
	/**
	 * Parsea un documento y devuelve contenido y metadatos
	 */
	parse(input: Buffer | string, fileName?: string): Promise<ParsedDocument>;

	/**
	 * Verifica si el parser puede manejar un archivo
	 */
	canParse(input: Buffer | string, fileName?: string): boolean;

	/**
	 * Obtiene los tipos de documentos soportados
	 */
	getSupportedTypes(): DocumentType[];

	/**
	 * Obtiene las capacidades del parser
	 */
	getCapabilities(): ParserCapabilities;
}

export interface IParserRegistry {
	/**
	 * Registra un parser para un tipo de documento
	 */
	registerParser(type: DocumentType, parser: IParser): void;

	/**
	 * Desregistra un parser
	 */
	unregisterParser(type: DocumentType): void;

	/**
	 * Obtiene un parser por tipo de documento
	 */
	getParser(type: DocumentType): IParser;

	/**
	 * Obtiene todos los parsers
	 */
	getAllParsers(): Map<DocumentType, IParser>;

	/**
	 * Detecta qué parser usar para un archivo
	 */
	detectParser(input: Buffer | string, fileName?: string): IParser;

	/**
	 * Obtiene parsers soportados
	 */
	getSupportedTypes(): DocumentType[];
}

// Tipos auxiliares
export interface ParsedDocument {
	content: string;
	metadata: DocumentMetadata;
}

export interface DocumentMetadata {
	language?: string;
	lineCount: number;
	estimatedComplexity: "low" | "medium" | "high";
	hasComments: boolean;
	hasTests: boolean;
	// Campos extendidos para semantic analysis
	entities?: CodeEntity[];
	dependencies?: CodeDependency[];
	patterns?: BusinessPattern[];
	complexity?: CodeComplexityMetrics;
	exports?: string[];
	entryPoints?: string[];
	// Otros campos según tipo de documento
	[key: string]: unknown;
}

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

export interface CodeDependency {
	source: string;
	items: string[];
	isDefault?: boolean;
	line: number;
}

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

export interface CodeComplexityMetrics {
	cyclomatic: number;
	cognitive: number;
	linesOfCode: number;
	commentRatio: number;
}

export interface ParserCapabilities {
	supportsStreaming: boolean;
	supportsMetadata: boolean;
	supportsStructure: boolean;
	maxFileSizeMB: number;
	supportedEncodings: string[];
	parsingSpeedMBPerSec: number;
	errorHandling: ErrorHandlingCapabilities;
}

export interface ErrorHandlingCapabilities {
	canRecoverFromErrors: boolean;
	providesDetailedErrors: boolean;
	fallbackStrategies: string[];
}

// Tipos específicos para diferentes categorías de parsers
export interface ICodeParser extends IParser {
	getLanguage(): string;
	getSupportedExtensions(): string[];
}

export interface ITextParser extends IParser {
	getEncoding(): string;
	supportsMultiline: boolean;
}

export interface IDataParser extends IParser {
	getDataSchema?(): Record<string, unknown>;
	getRowCount?(): number;
	getColumnNames?(): string[];
}
