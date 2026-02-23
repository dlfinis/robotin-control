import {
  Document as LlamaDocument,
  SentenceSplitter,
  TokenTextSplitter,
  MarkdownNodeParser,
} from 'llamaindex';

export interface Chunk {
  id: string;
  content: string;
  metadata: {
    docId: string;
    docName: string;
    index: number;
    type: 'text' | 'markdown' | 'code';
    header?: string;
  };
}

export interface ChunkingOptions {
  chunkSize?: number;
  chunkOverlap?: number;
  strategy?: 'sentence' | 'token' | 'markdown';
}

export class LlamaIndexChunker {
  private options: Required<ChunkingOptions>;

  constructor(options: ChunkingOptions = {}) {
    this.options = {
      chunkSize: options.chunkSize ?? 1024,
      chunkOverlap: options.chunkOverlap ?? 200,
      strategy: options.strategy ?? 'sentence',
    };
  }

  /**
   * Chunk content using LlamaIndex strategies
   */
  async chunkContent(
    content: string,
    docId: string,
    docName: string,
    fileType: string = 'txt'
  ): Promise<Chunk[]> {
    // Create LlamaIndex document
    const doc = new LlamaDocument({
      text: content,
      metadata: {
        docId,
        docName,
        fileType,
      },
    });

    // Select splitter based on strategy and file type
    const splitter = this.getSplitter(fileType);

    // Split into nodes
    const nodes = await splitter.getNodesFromDocuments([doc]);

    // Convert to our Chunk format
    return nodes.map((node, index) => ({
      id: `${docId}-chunk-${index}`,
      content: node.getContent(),
      metadata: {
        docId,
        docName,
        index,
        type: this.detectType(fileType),
        header: this.extractHeader(node.getContent()),
      },
    }));
  }

  /**
   * Get the appropriate splitter based on file type
   */
  private getSplitter(fileType: string) {
    const { chunkSize, chunkOverlap } = this.options;

    // Use Markdown parser for markdown files
    if (fileType === 'md' || fileType === 'markdown') {
      return new MarkdownNodeParser({
        includeMetadata: true,
        includePrevNextRel: true,
      });
    }

    // Use Token splitter for code files
    if (['js', 'ts', 'py', 'java', 'cpp', 'c', 'go', 'rs'].includes(fileType)) {
      return new TokenTextSplitter({
        chunkSize,
        chunkOverlap,
        separator: '\n',
      });
    }

    // Default: Sentence splitter (best for general text)
    return new SentenceSplitter({
      chunkSize,
      chunkOverlap,
      separator: '\n',
    });
  }

  /**
   * Detect content type from file extension
   */
  private detectType(fileType: string): 'text' | 'markdown' | 'code' {
    if (fileType === 'md' || fileType === 'markdown') return 'markdown';
    if (['js', 'ts', 'py', 'java', 'cpp', 'c', 'go', 'rs'].includes(fileType)) {
      return 'code';
    }
    return 'text';
  }

  /**
   * Extract header from chunk content (for markdown)
   */
  private extractHeader(content: string): string | undefined {
    const lines = content.split('\n');
    const firstLine = lines[0].trim();
    
    // Check if first line is a markdown header
    const headerMatch = firstLine.match(/^#{1,3}\s+(.+)$/);
    if (headerMatch) {
      return headerMatch[1];
    }
    
    return undefined;
  }
}

// Singleton instance
let chunkerInstance: LlamaIndexChunker | null = null;

export function getChunker(options?: ChunkingOptions): LlamaIndexChunker {
  if (!chunkerInstance) {
    chunkerInstance = new LlamaIndexChunker(options);
  }
  return chunkerInstance;
}
