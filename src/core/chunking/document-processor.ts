import { LlamaIndexChunker, Chunk } from './llamaindex-chunker';
import { UnstructuredParser, ParsedElement } from './unstructured-parser';

export interface ProcessedDocument {
  chunks: Chunk[];
  metadata: {
    totalChunks: number;
    totalChars: number;
    elements?: ParsedElement[];
    structure?: {
      headers: number;
      paragraphs: number;
      tables: number;
    };
  };
}

export interface ProcessingOptions {
  useUnstructured?: boolean;
  chunkSize?: number;
  chunkOverlap?: number;
  strategy?: 'sentence' | 'token' | 'markdown';
}

export class DocumentProcessor {
  private chunker: LlamaIndexChunker;
  private parser: UnstructuredParser;

  constructor(options: ProcessingOptions = {}) {
    this.chunker = new LlamaIndexChunker({
      chunkSize: options.chunkSize,
      chunkOverlap: options.chunkOverlap,
      strategy: options.strategy,
    });
    this.parser = new UnstructuredParser();
  }

  /**
   * Process a document: parse with Unstructured, then chunk with LlamaIndex
   */
  async processDocument(
    content: string | Buffer,
    docId: string,
    docName: string,
    fileType: string,
    options: ProcessingOptions = {}
  ): Promise<ProcessedDocument> {
    let textContent: string;
    let elements: ParsedElement[] | undefined;

    // Step 1: Parse with Unstructured if enabled and content is Buffer
    if (options.useUnstructured && Buffer.isBuffer(content)) {
      try {
        elements = await this.parser.parseFileWithFallback(
          content,
          docName,
          this.getMimeType(fileType),
          content.toString('utf-8')
        );
        
        // Reconstruct structured text from elements
        textContent = this.parser.reconstructDocument(elements);
        
        console.log(`[DocumentProcessor] Unstructured parsed ${elements.length} elements`);
      } catch (error) {
        console.warn('[DocumentProcessor] Unstructured failed, using raw content:', error);
        textContent = content.toString('utf-8');
      }
    } else if (Buffer.isBuffer(content)) {
      textContent = content.toString('utf-8');
    } else {
      textContent = content;
    }

    // Step 2: Chunk with LlamaIndex
    const chunks = await this.chunker.chunkContent(
      textContent,
      docId,
      docName,
      fileType
    );

    // Step 3: Calculate metadata
    const totalChars = chunks.reduce((sum, c) => sum + c.content.length, 0);
    const structure = elements ? this.calculateStructure(elements) : undefined;

    return {
      chunks,
      metadata: {
        totalChunks: chunks.length,
        totalChars,
        elements,
        structure,
      },
    };
  }

  /**
   * Process multiple documents in parallel
   */
  async processDocuments(
    documents: Array<{
      content: string | Buffer;
      docId: string;
      docName: string;
      fileType: string;
    }>,
    options?: ProcessingOptions
  ): Promise<Map<string, ProcessedDocument>> {
    const results = new Map<string, ProcessedDocument>();

    await Promise.all(
      documents.map(async (doc) => {
        const result = await this.processDocument(
          doc.content,
          doc.docId,
          doc.docName,
          doc.fileType,
          options
        );
        results.set(doc.docId, result);
      })
    );

    return results;
  }

  /**
   * Get MIME type from file extension
   */
  private getMimeType(fileType: string): string {
    const mimeTypes: Record<string, string> = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      doc: 'application/msword',
      txt: 'text/plain',
      md: 'text/markdown',
      html: 'text/html',
      json: 'application/json',
    };
    return mimeTypes[fileType.toLowerCase()] || 'text/plain';
  }

  /**
   * Calculate document structure from parsed elements
   */
  private calculateStructure(elements: ParsedElement[]): {
    headers: number;
    paragraphs: number;
    tables: number;
  } {
    const grouped = this.parser.groupByType(elements);
    
    return {
      headers: (grouped['header'] || []).length + (grouped['title'] || []).length,
      paragraphs: (grouped['paragraph'] || []).length + (grouped['text'] || []).length,
      tables: (grouped['table'] || []).length,
    };
  }
}

// Singleton instance
let processorInstance: DocumentProcessor | null = null;

export function getDocumentProcessor(options?: ProcessingOptions): DocumentProcessor {
  if (!processorInstance) {
    processorInstance = new DocumentProcessor(options);
  }
  return processorInstance;
}
