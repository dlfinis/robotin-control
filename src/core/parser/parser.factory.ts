import type { DocumentType } from "../../models/types";
import { CodeParser } from "./code.parser";
import { CsvParser } from "./csv.parser";
import { DocxParser } from "./docx.parser";
import { JsonParser } from "./json.parser";
import { OpenAPIParser } from "./openapi.parser";
import type { DocumentParser } from "./parser.interface";
import { PdfParser } from "./pdf.parser";
import { PlantUMLParser } from "./plantuml.parser";
import { SemanticCodeParser } from "./semantic-code.parser";
import { TxtParser } from "./txt.parser";
import { YamlParser } from "./yaml.parser";

/**
 * Factory for creating document parsers
 * Provides parser selection by type and auto-detection
 */
export class ParserFactory {
	private static txtParser = new TxtParser();
	private static openAPIParser = new OpenAPIParser();
	private static plantUMLParser = new PlantUMLParser();
	private static pdfParser = new PdfParser();
	private static docxParser = new DocxParser();
	private static csvParser = new CsvParser();
	private static jsonParser = new JsonParser();
	private static yamlParser = new YamlParser();
	private static codeParser = new CodeParser();
	private static semanticCodeParser = new SemanticCodeParser();

	/**
	 * Get a parser for a specific document type
	 * @param type - The document type
	 * @returns The appropriate parser
	 * @throws Error if type is not supported
	 */
	static getParser(type: DocumentType): DocumentParser {
		switch (type) {
			case "txt" as DocumentType:
				return ParserFactory.txtParser;
			case "openapi" as DocumentType:
				return ParserFactory.openAPIParser;
			case "plantuml" as DocumentType:
				return ParserFactory.plantUMLParser;
			case "pdf" as DocumentType:
				return ParserFactory.pdfParser;
			case "docx" as DocumentType:
				return ParserFactory.docxParser;
			case "csv" as DocumentType:
				return ParserFactory.csvParser;
			case "json" as DocumentType:
				return ParserFactory.jsonParser;
			case "yaml" as DocumentType:
				return ParserFactory.yamlParser;
			case "code" as DocumentType:
				// Use semantic parser for code files
				return ParserFactory.semanticCodeParser;
			default:
				throw new Error(`Unsupported document type: ${type}`);
		}
	}

	/**
	 * Auto-detect the document type and return appropriate parser
	 * Order matters: more specific formats first
	 * @param input - Raw document content
	 * @param fileName - Optional filename for additional hints
	 * @returns The detected parser and type
	 * @throws Error if type cannot be detected
	 */
	static detectParser(
		input: Buffer | string,
		fileName?: string,
	): { parser: DocumentParser; type: DocumentType } {
		// Binary formats first (PDF, DOCX) - they have magic numbers
		if (ParserFactory.pdfParser.canParse(input, fileName)) {
			return { parser: ParserFactory.pdfParser, type: "pdf" as DocumentType };
		}
		if (ParserFactory.docxParser.canParse(input, fileName)) {
			return { parser: ParserFactory.docxParser, type: "docx" as DocumentType };
		}

		// Structured data formats
		if (ParserFactory.csvParser.canParse(input, fileName)) {
			return { parser: ParserFactory.csvParser, type: "csv" as DocumentType };
		}
		if (ParserFactory.jsonParser.canParse(input, fileName)) {
			return { parser: ParserFactory.jsonParser, type: "json" as DocumentType };
		}

		// Code files (check before YAML to avoid conflicts)
		if (ParserFactory.semanticCodeParser.canParse(input, fileName)) {
			return { parser: ParserFactory.semanticCodeParser, type: "code" as DocumentType };
		}

		// Config/Spec formats
		if (ParserFactory.yamlParser.canParse(input, fileName)) {
			return { parser: ParserFactory.yamlParser, type: "yaml" as DocumentType };
		}
		if (ParserFactory.openAPIParser.canParse(input, fileName)) {
			return {
				parser: ParserFactory.openAPIParser,
				type: "openapi" as DocumentType,
			};
		}
		if (ParserFactory.plantUMLParser.canParse(input, fileName)) {
			return {
				parser: ParserFactory.plantUMLParser,
				type: "plantuml" as DocumentType,
			};
		}

		// Text formats (fallback)
		if (ParserFactory.txtParser.canParse(input, fileName)) {
			return { parser: ParserFactory.txtParser, type: "txt" as DocumentType };
		}

		// Default to txt for unknown text files
		if (fileName) {
			const ext = fileName.toLowerCase().split(".").pop();
			if (ext && ["txt", "md", "markdown", "rst"].includes(ext)) {
				return { parser: ParserFactory.txtParser, type: "txt" as DocumentType };
			}
		}

		throw new Error(`Cannot detect document type${fileName ? ` for file: ${fileName}` : ""}`);
	}

	/**
	 * Get all supported document types
	 */
	static getSupportedTypes(): DocumentType[] {
		return [
			"txt",
			"openapi",
			"plantuml",
			"pdf",
			"docx",
			"csv",
			"json",
			"yaml",
			"code",
		] as DocumentType[];
	}

	/**
	 * Get supported file extensions
	 */
	static getSupportedExtensions(): string[] {
		return [
			// Text
			".txt",
			".md",
			".markdown",
			".mdx",
			".rst",
			// OpenAPI
			".yaml",
			".yml",
			".json",
			// PlantUML
			".puml",
			".plantuml",
			// PDF
			".pdf",
			// Word
			".docx",
			// CSV
			".csv",
			// JSON
			".json",
			// Code (subset of most common)
			".js",
			".jsx",
			".ts",
			".tsx",
			".mjs",
			".cjs",
			".py",
			".pyx",
			".ipynb",
			".html",
			".htm",
			".css",
			".scss",
			".sass",
			".less",
			".java",
			".kt",
			".scala",
			".go",
			".rs",
			".rb",
			".php",
			".c",
			".cpp",
			".cc",
			".h",
			".hpp",
			".cs",
			".swift",
			".dart",
			".sh",
			".bash",
			".zsh",
			".fish",
			".ps1",
			".sql",
			".xml",
			".toml",
			".ini",
			".cfg",
			".env",
			".graphql",
			".gql",
			".lua",
			".r",
			".pl",
			".ex",
			".exs",
			".erl",
			".ml",
			".nim",
			".zig",
			".v",
			".sol",
		];
	}

	/**
	 * Check if a document type is supported
	 */
	static isSupported(type: string): boolean {
		return ["txt", "openapi", "plantuml", "pdf", "docx", "csv", "json", "yaml", "code"].includes(
			type,
		);
	}

	/**
	 * Check if a file extension is supported
	 */
	static isExtensionSupported(ext: string): boolean {
		return ParserFactory.getSupportedExtensions().includes(ext.toLowerCase());
	}
}
