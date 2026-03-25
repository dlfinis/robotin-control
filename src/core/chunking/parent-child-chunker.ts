/**
 * Parent-Child Hierarchical Chunking Service
 *
 * Implements hierarchical chunking that preserves document structure:
 * - Parent chunks: Major sections (H1, H2, H3 headers) with full context
 * - Child chunks: Small chunks (200-400 tokens) within each section
 *
 * Benefits:
 * 1. Better context preservation through parent references
 * 2. More precise retrieval with small child chunks
 * 3. Hierarchical navigation through header structure
 *
 * @module Alfrederix/Chunking
 */

import type { DocumentId, ProjectId } from "@/models/types";
import { getLogger } from "@/utils/logger";

const COMPONENT = "ParentChildChunker";
const logger = getLogger().child({ module: COMPONENT });

/**
 * Header level in document hierarchy
 */
export type HeaderLevel = 1 | 2 | 3;

/**
 * Parsed header from document
 */
export interface ParsedHeader {
	level: HeaderLevel;
	text: string;
	position: number; // Character position in document
}

/**
 * Hierarchical chunk with parent-child relationships
 */
export interface HierarchicalChunk {
	id: string;
	documentId: DocumentId;
	projectId: ProjectId;
	content: string;
	level: HeaderLevel;
	header: string;
	headerPath: string; // Full path: "H1 > H2 > H3"
	parentId?: string;
	childIds: string[];
	position: number;
	tokenCount: number;
	metadata: {
		type: "parent" | "child";
		sectionStart: number;
		sectionEnd: number;
	};
}

/**
 * Configuration for parent-child chunking
 */
export interface ParentChildChunkingConfig {
	/** Maximum tokens for child chunks */
	childChunkSize: number;
	/** Overlap between child chunks in tokens */
	childChunkOverlap: number;
	/** Maximum tokens for parent chunks (0 = unlimited) */
	parentChunkLimit: number;
	/** Whether to include parent content in child context */
	includeParentContext: boolean;
	/** Minimum section size to create separate parent chunk */
	minSectionSize: number;
}

/**
 * Default configuration
 */
export const DEFAULT_PARENT_CHILD_CONFIG: ParentChildChunkingConfig = {
	childChunkSize: 300, // ~300 tokens = ~1200 chars
	childChunkOverlap: 50, // ~50 tokens overlap
	parentChunkLimit: 0, // Unlimited for parent
	includeParentContext: true,
	minSectionSize: 100, // Minimum 100 chars for section
};

/**
 * Document section with hierarchical structure
 */
interface DocumentSection {
	level: HeaderLevel;
	header: string;
	headerPath: string;
	content: string;
	position: number;
	parent?: DocumentSection;
	children: DocumentSection[];
}

/**
 * Parent-Child Chunking Service
 *
 * Creates hierarchical chunks preserving document structure:
 * 1. Parses document headers (H1, H2, H3)
 * 2. Creates document section tree
 * 3. Generates parent chunks for each section
 * 4. Generates child chunks within each section
 */
export class ParentChildChunker {
	private config: ParentChildChunkingConfig;

	constructor(config: Partial<ParentChildChunkingConfig> = {}) {
		this.config = { ...DEFAULT_PARENT_CHILD_CONFIG, ...config };
	}

	/**
	 * Chunk document using parent-child hierarchy
	 *
	 * @param content - Document content (Markdown format)
	 * @param documentId - Document ID
	 * @param projectId - Project ID
	 * @returns Array of hierarchical chunks
	 */
	chunkDocument(
		content: string,
		documentId: DocumentId,
		projectId: ProjectId,
	): HierarchicalChunk[] {
		const startTime = Date.now();
		logger.info("Starting parent-child chunking", {
			documentId,
			contentLength: content.length,
		});

		try {
			// Step 1: Parse headers and create section tree
			const sections = this.parseSections(content);

			if (sections.length === 0) {
				// No headers found - treat entire document as single section
				logger.debug("No headers found, creating flat chunking");
				return this.createFlatChunks(content, documentId, projectId);
			}

			// Step 2: Generate hierarchical chunks from sections
			const chunks: HierarchicalChunk[] = [];
			const chunkMap = new Map<string, HierarchicalChunk>();

			for (const section of sections) {
				this.processSection(section, documentId, projectId, chunks, chunkMap);
			}

			// Step 3: Link parent-child relationships
			this.linkRelationships(chunks, chunkMap);

			const duration = Date.now() - startTime;
			logger.info("Parent-child chunking completed", {
				documentId,
				sectionCount: sections.length,
				chunkCount: chunks.length,
				parentChunks: chunks.filter((c) => c.metadata.type === "parent").length,
				childChunks: chunks.filter((c) => c.metadata.type === "child").length,
				durationMs: duration,
			});

			return chunks;
		} catch (error) {
			logger.error("Parent-child chunking failed", {
				error: error instanceof Error ? error.message : error,
				documentId,
			});
			throw error;
		}
	}

	/**
	 * Parse document into hierarchical sections based on headers
	 */
	private parseSections(content: string): DocumentSection[] {
		const headers = this.extractHeaders(content);

		if (headers.length === 0) {
			return [];
		}

		const sections: DocumentSection[] = [];
		const sectionStack: DocumentSection[] = [];

		for (let i = 0; i < headers.length; i++) {
			const header = headers[i];
			const nextHeader = headers[i + 1];

			// Extract content between this header and next
			const contentStart = header.position + this.getHeaderLine(content, header).length;
			const contentEnd = nextHeader ? nextHeader.position : content.length;
			const sectionContent = content.slice(contentStart, contentEnd).trim();

			// Skip sections that are too small
			if (sectionContent.length < this.config.minSectionSize) {
				continue;
			}

			// Build header path
			const headerPath = this.buildHeaderPath(sectionStack, header.text);

			const section: DocumentSection = {
				level: header.level,
				header: header.text,
				headerPath,
				content: sectionContent,
				position: header.position,
				parent: undefined,
				children: [],
			};

			// Find parent in stack
			while (
				sectionStack.length > 0 &&
				sectionStack[sectionStack.length - 1].level >= header.level
			) {
				sectionStack.pop();
			}

			if (sectionStack.length > 0) {
				section.parent = sectionStack[sectionStack.length - 1];
				section.parent.children.push(section);
			}

			sectionStack.push(section);
			sections.push(section);
		}

		return sections;
	}

	/**
	 * Extract headers from Markdown content
	 */
	private extractHeaders(content: string): ParsedHeader[] {
		const headers: ParsedHeader[] = [];

		// Match Markdown headers: # H1, ## H2, ### H3
		// Support both ATX (#) and Setext (underlined) styles
		const headerRegex = /^(#{1,3})\s+(.+)$/gm;

		let match: RegExpExecArray | null;
		// biome-ignore lint/suspicious/noAssignInExpressions: Required for regex matching loop
		while ((match = headerRegex.exec(content)) !== null) {
			const level = match[1].length as HeaderLevel;
			const text = match[2].trim();
			const position = match.index;

			headers.push({ level, text, position });
		}

		return headers;
	}

	/**
	 * Get the full line containing the header
	 */
	private getHeaderLine(content: string, header: ParsedHeader): string {
		const endOfLine = content.indexOf("\n", header.position);
		return content.slice(header.position, endOfLine !== -1 ? endOfLine : content.length);
	}

	/**
	 * Build header path from stack and current header
	 */
	private buildHeaderPath(stack: DocumentSection[], currentHeader: string): string {
		const pathParts = stack.map((s) => s.header);
		pathParts.push(currentHeader);
		return pathParts.join(" > ");
	}

	/**
	 * Process a section into parent and child chunks
	 */
	private processSection(
		section: DocumentSection,
		documentId: DocumentId,
		projectId: ProjectId,
		chunks: HierarchicalChunk[],
		chunkMap: Map<string, HierarchicalChunk>,
	): void {
		// Create parent chunk
		const parentId = this.generateChunkId(documentId, section.header, section.position, "parent");

		// Build parent content: header + section content
		let parentContent = `# ${section.header}\n\n${section.content}`;

		// Apply parent limit if configured
		if (this.config.parentChunkLimit > 0) {
			const limit = this.config.parentChunkLimit * 4; // Approximate chars per token
			if (parentContent.length > limit) {
				parentContent = `${parentContent.slice(0, limit)}\n\n[Content truncated...]`;
			}
		}

		const parentChunk: HierarchicalChunk = {
			id: parentId,
			documentId,
			projectId,
			content: parentContent,
			level: section.level,
			header: section.header,
			headerPath: section.headerPath,
			childIds: [],
			position: section.position,
			tokenCount: this.estimateTokens(parentContent),
			metadata: {
				type: "parent",
				sectionStart: section.position,
				sectionEnd: section.position + section.content.length,
			},
		};

		chunks.push(parentChunk);
		chunkMap.set(parentId, parentChunk);

		// Create child chunks
		const childChunks = this.createChildChunks(
			section.content,
			section.header,
			parentId,
			documentId,
			projectId,
			section.position,
		);

		for (const child of childChunks) {
			chunks.push(child);
			chunkMap.set(child.id, child);
			parentChunk.childIds.push(child.id);
		}

		// Recursively process child sections
		for (const childSection of section.children) {
			this.processSection(childSection, documentId, projectId, chunks, chunkMap);
		}
	}

	/**
	 * Create child chunks from section content
	 */
	private createChildChunks(
		content: string,
		header: string,
		parentId: string,
		documentId: DocumentId,
		projectId: ProjectId,
		basePosition: number,
	): HierarchicalChunk[] {
		const chunks: HierarchicalChunk[] = [];
		const chunkSize = this.config.childChunkSize * 4; // Approximate chars per token
		const overlap = this.config.childChunkOverlap * 4;

		// Split content into paragraphs first
		const paragraphs = content.split(/\n\n+/);

		let currentChunk = "";
		let currentPosition = basePosition;
		let chunkIndex = 0;

		for (let i = 0; i < paragraphs.length; i++) {
			const paragraph = paragraphs[i].trim();

			if (paragraph.length === 0) continue;

			// Check if adding this paragraph exceeds chunk size
			if (currentChunk.length + paragraph.length > chunkSize && currentChunk.length > 0) {
				// Save current chunk
				const chunkId = this.generateChunkId(
					documentId,
					header,
					basePosition,
					`child-${chunkIndex}`,
				);
				chunks.push({
					id: chunkId,
					documentId,
					projectId,
					content: currentChunk.trim(),
					level: 3, // Child chunks are always level 3
					header,
					headerPath: header, // Will be updated later
					parentId,
					childIds: [],
					position: currentPosition,
					tokenCount: this.estimateTokens(currentChunk),
					metadata: {
						type: "child",
						sectionStart: currentPosition,
						sectionEnd: currentPosition + currentChunk.length,
					},
				});

				// Start new chunk with overlap
				const overlapStart = Math.max(0, currentChunk.length - overlap);
				currentChunk = `${currentChunk.slice(overlapStart)}\n\n${paragraph}`;
				currentPosition += overlapStart;
				chunkIndex++;
			} else {
				currentChunk += (currentChunk ? "\n\n" : "") + paragraph;
			}
		}

		// Don't forget the last chunk
		if (currentChunk.trim().length > 0) {
			const chunkId = this.generateChunkId(documentId, header, basePosition, `child-${chunkIndex}`);
			chunks.push({
				id: chunkId,
				documentId,
				projectId,
				content: currentChunk.trim(),
				level: 3,
				header,
				headerPath: header,
				parentId,
				childIds: [],
				position: currentPosition,
				tokenCount: this.estimateTokens(currentChunk),
				metadata: {
					type: "child",
					sectionStart: currentPosition,
					sectionEnd: currentPosition + currentChunk.length,
				},
			});
		}

		return chunks;
	}

	/**
	 * Create flat chunks when no headers are found
	 */
	private createFlatChunks(
		content: string,
		documentId: DocumentId,
		projectId: ProjectId,
	): HierarchicalChunk[] {
		const chunkSize = this.config.childChunkSize * 4;
		const chunks: HierarchicalChunk[] = [];

		// Simple sliding window chunking
		let position = 0;
		let chunkIndex = 0;

		while (position < content.length) {
			const chunkContent = content.slice(position, position + chunkSize);
			const chunkId = this.generateChunkId(documentId, "flat", position, `chunk-${chunkIndex}`);

			chunks.push({
				id: chunkId,
				documentId,
				projectId,
				content: chunkContent,
				level: 1,
				header: "Document",
				headerPath: "Document",
				childIds: [],
				position,
				tokenCount: this.estimateTokens(chunkContent),
				metadata: {
					type: "child",
					sectionStart: position,
					sectionEnd: position + chunkContent.length,
				},
			});

			position += chunkSize - this.config.childChunkOverlap * 4;
			chunkIndex++;

			// Avoid infinite loop on small remaining content
			if (position >= content.length - this.config.childChunkOverlap * 4) {
				break;
			}
		}

		return chunks;
	}

	/**
	 * Link parent-child relationships between chunks
	 */
	private linkRelationships(
		chunks: HierarchicalChunk[],
		chunkMap: Map<string, HierarchicalChunk>,
	): void {
		// Update header paths for all chunks
		for (const chunk of chunks) {
			if (chunk.parentId) {
				const parent = chunkMap.get(chunk.parentId);
				if (parent) {
					chunk.headerPath = parent.headerPath;
				}
			}
		}
	}

	/**
	 * Generate unique chunk ID
	 */
	private generateChunkId(
		documentId: string,
		header: string,
		position: number,
		suffix: string,
	): string {
		// Sanitize header for ID
		const sanitized = header
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.slice(0, 30);
		return `${documentId}-${sanitized}-${position}-${suffix}`;
	}

	/**
	 * Estimate token count from text
	 * Rough approximation: 1 token ≈ 4 characters
	 */
	private estimateTokens(text: string): number {
		return Math.ceil(text.length / 4);
	}

	/**
	 * Update configuration
	 */
	updateConfig(config: Partial<ParentChildChunkingConfig>): void {
		this.config = { ...this.config, ...config };
		logger.info("Configuration updated", { config: this.config });
	}

	/**
	 * Get current configuration
	 */
	getConfig(): ParentChildChunkingConfig {
		return { ...this.config };
	}
}

// Singleton instance
let parentChildChunkerInstance: ParentChildChunker | null = null;

/**
 * Get ParentChildChunker singleton
 */
export function getParentChildChunker(
	config?: Partial<ParentChildChunkingConfig>,
): ParentChildChunker {
	if (!parentChildChunkerInstance) {
		parentChildChunkerInstance = new ParentChildChunker(config);
	}
	return parentChildChunkerInstance;
}

/**
 * Reset ParentChildChunker singleton (for testing)
 */
export function resetParentChildChunker(): void {
	parentChildChunkerInstance = null;
}
