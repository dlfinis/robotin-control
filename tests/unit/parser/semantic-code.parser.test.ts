import { describe, expect, it } from "bun:test";
import {
	SemanticCodeParser,
	createCodeParser,
} from "../../../src/core/parser/semantic-code.parser";

describe("SemanticCodeParser", () => {
	const parser = new SemanticCodeParser();

	describe("canParse", () => {
		it("should parse TypeScript files", () => {
			expect(parser.canParse(Buffer.from(""), "test.ts")).toBe(true);
			expect(parser.canParse(Buffer.from(""), "test.tsx")).toBe(true);
		});

		it("should parse JavaScript files", () => {
			expect(parser.canParse(Buffer.from(""), "test.js")).toBe(true);
			expect(parser.canParse(Buffer.from(""), "test.jsx")).toBe(true);
		});

		it("should parse Python files", () => {
			expect(parser.canParse(Buffer.from(""), "test.py")).toBe(true);
		});

		it("should parse Go files", () => {
			expect(parser.canParse(Buffer.from(""), "test.go")).toBe(true);
		});

		it("should not parse non-code files", () => {
			expect(parser.canParse(Buffer.from(""), "test.txt")).toBe(false);
			expect(parser.canParse(Buffer.from(""), "test.pdf")).toBe(false);
		});
	});

	describe("parse - Basic Analysis (Fallback)", () => {
		it("should extract basic metadata from TypeScript", async () => {
			const code = `
// Simple function
function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

class Greeter {
  constructor(private greeting: string) {}
  
  greet(name: string): string {
    return \`\${this.greeting}, \${name}!\`;
  }
}
`;
			const result = await parser.parse(code, "test.ts");

			expect(result.metadata.language).toBe("typescript");
			expect(result.metadata.lineCount).toBeGreaterThan(0);
			expect(result.metadata.hasComments).toBe(true);
		});

		it("should detect test files", async () => {
			const code = `
describe('Calculator', () => {
  it('should add numbers', () => {
    expect(add(1, 2)).toBe(3);
  });
});
`;
			const result = await parser.parse(code, "test.ts");
			expect(result.metadata.hasTests).toBe(true);
		});

		it("should estimate complexity based on code size", async () => {
			const simpleCode = `function simple() { return 1; }`;
			const result = await parser.parse(simpleCode, "test.ts");
			expect(result.metadata.estimatedComplexity).toBe("low");
			// Complexity estimation is based on lines/100 + functions + classes*2
			// A score > 20 is medium, > 50 is high
		});
	});

	describe("parse - Semantic Metadata Structure", () => {
		it("should return semantic metadata structure even with fallback", async () => {
			const code = `
export function calculateSum(a: number, b: number): number {
  return a + b;
}
`;
			const result = await parser.parse(code, "test.ts");
			const metadata = result.metadata as any;

			// Should have semantic fields (even if empty due to fallback)
			expect(metadata.entities).toBeDefined();
			expect(Array.isArray(metadata.entities)).toBe(true);
			expect(metadata.dependencies).toBeDefined();
			expect(Array.isArray(metadata.dependencies)).toBe(true);
			expect(metadata.patterns).toBeDefined();
			expect(Array.isArray(metadata.patterns)).toBe(true);
			expect(metadata.exports).toBeDefined();
			expect(Array.isArray(metadata.exports)).toBe(true);
			expect(metadata.entryPoints).toBeDefined();
			expect(Array.isArray(metadata.entryPoints)).toBe(true);
			expect(metadata.complexity).toBeDefined();
		});

		it("should include complexity metrics structure", async () => {
			const code = `function test() {}`;
			const result = await parser.parse(code, "test.ts");
			const metadata = result.metadata as any;

			expect(metadata.complexity).toBeDefined();
			expect(typeof metadata.complexity.cyclomatic).toBe("number");
			expect(typeof metadata.complexity.cognitive).toBe("number");
			expect(typeof metadata.complexity.linesOfCode).toBe("number");
			expect(typeof metadata.complexity.commentRatio).toBe("number");
		});
	});

	describe("createCodeParser factory", () => {
		it("should create semantic parser by default", () => {
			const p = createCodeParser(true);
			expect(p).toBeDefined();
			expect(p.canParse).toBeDefined();
			expect(p.parse).toBeDefined();
		});

		it("should create basic parser when semantic is false", () => {
			const p = createCodeParser(false);
			expect(p).toBeDefined();
		});
	});

	describe("Language Support", () => {
		it("should support JavaScript/TypeScript", () => {
			expect(SemanticCodeParser.getLanguage("test.ts")).toBe("typescript");
			expect(SemanticCodeParser.getLanguage("test.tsx")).toBe("tsx");
			expect(SemanticCodeParser.getLanguage("test.js")).toBe("javascript");
		});

		it("should support Python", () => {
			expect(SemanticCodeParser.getLanguage("test.py")).toBe("python");
		});

		it("should support Go", () => {
			expect(SemanticCodeParser.getLanguage("test.go")).toBe("go");
		});

		it("should support Rust", () => {
			expect(SemanticCodeParser.getLanguage("test.rs")).toBe("rust");
		});

		it("should return unknown for unsupported extensions", () => {
			expect(SemanticCodeParser.getLanguage("test.xyz")).toBe("unknown");
		});

		it("should return supported extensions", () => {
			const extensions = SemanticCodeParser.getSupportedExtensions();
			expect(extensions).toContain(".ts");
			expect(extensions).toContain(".js");
			expect(extensions).toContain(".py");
			expect(extensions).toContain(".go");
		});
	});

	describe("Integration with ParserFactory", () => {
		it("should be used for code files by ParserFactory", async () => {
			// Import the factory to test integration
			const { ParserFactory } = await import("../../../src/core/parser/parser.factory");
			
			const code = `function test() { return 1; }`;
			const { parser, type } = ParserFactory.detectParser(code, "test.ts");
			
			expect(type).toBe("code");
			expect(parser).toBeDefined();
		});
	});
});
