/**
 * Contextual Retrieval
 *
 * Implementation of Anthropic's Contextual Retrieval technique (2024-2025).
 * Adds document-level context to each chunk before embedding, making chunks
 * self-contained and resolving ambiguities from cross-references.
 *
 * Key insight: A chunk like "Its population is 3.8 million" is ambiguous
 * without knowing "Its" refers to "Berlin" from the document context.
 *
 * Process:
 * 1. Extract document context (title, headers, summary)
 * 2. Prepend context to each chunk
 * 3. Embed the contextualized chunk
 * 4. Store both original and contextualized versions
 *
 * Impact: +15-30% improvement in retrieval accuracy
 *
 * Reference: https://www.anthropic.com/news/contextual-retrieval
 */

import { logger } from "../utils/logger";
import type { Chunk } from "./llamaindex-chunker";

const COMPONENT = "ContextualRetrieval";

/**
 * Context extraction options
 */
export interface ContextExtractionOptions {
	/** Include document title */
	includeTitle: boolean;
	/** Include section headers */
	includeHeaders: boolean;
	/** Include document summary */
	includeSummary: boolean;
	/** Include previous chunk context */
	includePrevContext: boolean;
	/** Maximum context length in characters */
	maxContextLength: number;
	/** Separator between context and content */
	contextSeparator: string;
}

/**
 * Default options
 */
export const DEFAULT_CONTEXT_OPTIONS: ContextExtractionOptions = {
	includeTitle: true,
	includeHeaders: true,
	includeSummary: false,
	includePrevContext: true,
	maxContextLength: 500,
	contextSeparator: " | ",
};

/**
 * Document context metadata
 */
export interface DocumentContext {
	title?: string;
	headers: string[];
	summary?: string;
	documentType: string;
}

/**
 * Chunk with contextual information
 */
export interface ContextualChunk extends Chunk {
	contextualizedContent: string;
	context: {
		title?: string;
		header?: string;
		prevContext?: string;
		summary?: string;
	};
}

/**
 * Contextual Retrieval Service
 */
export class ContextualRetrieval {
	private options: ContextExtractionOptions;

	constructor(options: Partial<ContextExtractionOptions> = {}) {
		this.options = { ...DEFAULT_CONTEXT_OPTIONS, ...options };
	}

	/**
	 * Add context to chunks before embedding
	 *
	 * @param chunks - Original chunks
	 * @param docContext - Document-level context
	 * @returns Contextualized chunks
	 */
	contextualizeChunks(chunks: Chunk[], docContext: DocumentContext): ContextualChunk[] {
		const startTime = Date.now();
		logger.info(COMPONENT, "Starting contextual retrieval", {
			chunkCount: chunks.length,
			documentType: docContext.documentType,
		});

		const contextualChunks: ContextualChunk[] = [];

		for (let i = 0; i < chunks.length; i++) {
			const chunk = chunks[i];
			const prevChunk = i > 0 ? chunks[i - 1] : null;

			// Build context for this chunk
			const context = this.buildChunkContext(chunk, docContext, prevChunk, contextualChunks);

			// Create contextualized content
			const contextualizedContent = this.createContextualizedContent(chunk.content, context);

			contextualChunks.push({
				...chunk,
				content: chunk.content, // Keep original
				contextualizedContent,
				context: {
					title: context.title,
					header: context.header,
					prevContext: context.prevContext,
					summary: context.summary,
				},
			});
		}

		const duration = Date.now() - startTime;
		logger.info(COMPONENT, "Contextual retrieval completed", {
			chunkCount: contextualChunks.length,
			avgContextLength: this.calculateAvgContextLength(contextualChunks),
			durationMs: duration,
		});

		return contextualChunks;
	}

	/**
	 * Build context for a specific chunk
	 */
	private buildChunkContext(
		chunk: Chunk,
		docContext: DocumentContext,
		prevChunk: Chunk | null,
		processedChunks: ContextualChunk[],
	): {
		title?: string;
		header?: string;
		prevContext?: string;
		summary?: string;
	} {
		const context: {
			title?: string;
			header?: string;
			prevContext?: string;
			summary?: string;
		} = {};

		// Add document title
		if (this.options.includeTitle && docContext.title) {
			context.title = docContext.title;
		}

		// Add relevant header
		if (this.options.includeHeaders && docContext.headers.length > 0) {
			context.header = this.findRelevantHeader(chunk, docContext.headers);
		}

		// Add document summary
		if (this.options.includeSummary && docContext.summary) {
			context.summary = docContext.summary;
		}

		// Add previous chunk context for continuity
		if (this.options.includePrevContext && prevChunk) {
			context.prevContext = this.extractKeyInfo(prevChunk.content);
		}

		return context;
	}

	/**
	 * Find the most relevant header for a chunk
	 */
	private findRelevantHeader(chunk: Chunk, headers: string[]): string | undefined {
		// Simple heuristic: use the last header before this chunk
		// In production, this could use position matching or embeddings
		const chunkIndex = chunk.metadata.index;

		// Distribute headers across chunks
		const headerIndex = Math.min(
			Math.floor((chunkIndex / 10) * headers.length),
			headers.length - 1,
		);

		return headers[headerIndex];
	}

	/**
	 * Extract key information from previous chunk for continuity
	 */
	private extractKeyInfo(content: string): string {
		// Extract subject/entity from previous chunk
		// Simple heuristic: first sentence or first 100 chars
		const firstSentence = content.split(/[.!?]/)[0];
		return firstSentence.length > 100 ? `${firstSentence.substring(0, 100)}...` : firstSentence;
	}

	/**
	 * Create contextualized content by prepending context
	 */
	private createContextualizedContent(
		content: string,
		context: {
			title?: string;
			header?: string;
			prevContext?: string;
			summary?: string;
		},
	): string {
		const contextParts: string[] = [];

		if (context.title) {
			contextParts.push(`[${context.title}]`);
		}

		if (context.header) {
			contextParts.push(`Section: ${context.header}`);
		}

		if (context.summary) {
			contextParts.push(`Context: ${context.summary}`);
		}

		if (context.prevContext) {
			contextParts.push(`Previously: ${context.prevContext}`);
		}

		if (contextParts.length === 0) {
			return content;
		}

		const contextStr = contextParts.join(this.options.contextSeparator);

		// Check total length
		const totalLength = contextStr.length + content.length + 4; // 4 for "\n\n"
		if (totalLength > this.options.maxContextLength * 2) {
			// Truncate context if too long
			const availableSpace = this.options.maxContextLength * 2 - content.length - 4;
			const truncatedContext = `${contextStr.substring(0, Math.max(0, availableSpace - 3))}...`;
			return `${truncatedContext}\n\n${content}`;
		}

		return `${contextStr}\n\n${content}`;
	}

	/**
	 * Extract document context from content
	 */
	extractDocumentContext(content: string, docName: string, documentType: string): DocumentContext {
		const headers: string[] = [];
		let title: string | undefined;

		// Extract markdown headers
		const headerRegex = /^(#{1,3})\s+(.+)$/gm;
		let match: RegExpExecArray | null = null;
		// biome-ignore lint/suspicious/noAssignInExpressions: Required for regex matching loop
		while ((match = headerRegex.exec(content)) !== null) {
			const level = match[1].length;
			const text = match[2].trim();

			if (level === 1 && !title) {
				title = text;
			} else {
				headers.push(text);
			}
		}

		// If no title found, use document name
		if (!title) {
			title = docName.replace(/\.[^/.]+$/, ""); // Remove extension
		}

		return {
			title,
			headers,
			documentType,
		};
	}

	/**
	 * Generate document summary using LLM (placeholder)
	 */
	async generateDocumentSummary(
		content: string,
		summarizeFn: (text: string) => Promise<string>,
	): Promise<string> {
		// Truncate if too long
		const maxLength = 4000;
		const truncated =
			content.length > maxLength ? `${content.substring(0, maxLength)}...` : content;

		try {
			const summary = await summarizeFn(truncated);
			return summary;
		} catch (error) {
			logger.warn(COMPONENT, "Failed to generate summary", { error });
			return "";
		}
	}

	/**
	 * Calculate average context length added
	 */
	private calculateAvgContextLength(chunks: ContextualChunk[]): number {
		if (chunks.length === 0) return 0;

		let totalContextLength = 0;
		for (const chunk of chunks) {
			totalContextLength += chunk.contextualizedContent.length - chunk.content.length;
		}

		return Math.round(totalContextLength / chunks.length);
	}

	/**
	 * Update options
	 */
	updateOptions(options: Partial<ContextExtractionOptions>): void {
		this.options = { ...this.options, ...options };
		logger.info(COMPONENT, "Options updated", { options: this.options });
	}

	/**
	 * Get current options
	 */
	getOptions(): ContextExtractionOptions {
		return { ...this.options };
	}
}

// Singleton instance
let contextualRetrievalInstance: ContextualRetrieval | null = null;

/**
 * Get ContextualRetrieval singleton
 */
export function getContextualRetrieval(
	options?: Partial<ContextExtractionOptions>,
): ContextualRetrieval {
	if (!contextualRetrievalInstance) {
		contextualRetrievalInstance = new ContextualRetrieval(options);
	}
	return contextualRetrievalInstance;
}

/**
 * Reset singleton (for testing)
 */
export function resetContextualRetrieval(): void {
	contextualRetrievalInstance = null;
}
