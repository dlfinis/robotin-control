import { UnstructuredClient } from 'unstructured-client';
import { PartitionResponse } from 'unstructured-client/sdk/models/operations';

export interface ParsedElement {
  type: string;
  text: string;
  metadata: {
    pageNumber?: number;
    filename?: string;
    [key: string]: any;
  };
}

export interface UnstructuredOptions {
  apiKey?: string;
  apiUrl?: string;
  strategy?: 'fast' | 'hi_res' | 'auto';
}

export class UnstructuredParser {
  private client: UnstructuredClient;
  private strategy: string;

  constructor(options: UnstructuredOptions = {}) {
    this.client = new UnstructuredClient({
      security: {
        apiKeyAuth: options.apiKey || process.env.UNSTRUCTURED_API_KEY,
      },
      serverURL: options.apiUrl || 'https://api.unstructured.io',
    });
    this.strategy = options.strategy || 'auto';
  }

  /**
   * Parse a file using Unstructured API
   */
  async parseFile(
    fileBuffer: Buffer,
    filename: string,
    contentType: string
  ): Promise<ParsedElement[]> {
    try {
      const response = await this.client.general.partition({
        partitionParameters: {
          files: {
            content: fileBuffer,
            fileName: filename,
          },
          strategy: this.strategy as any,
          // Extract tables, images, etc.
          extractImageBlockTypes: ['image', 'table'],
          // Include metadata
          includePageBreaks: true,
        },
      });

      if (response.statusCode !== 200) {
        throw new Error(`Unstructured API error: ${response.statusCode}`);
      }

      return this.transformElements(response.elements || []);
    } catch (error) {
      console.error('Unstructured parsing error:', error);
      throw error;
    }
  }

  /**
   * Parse file with local fallback if API fails
   */
  async parseFileWithFallback(
    fileBuffer: Buffer,
    filename: string,
    contentType: string,
    fallbackText: string
  ): Promise<ParsedElement[]> {
    try {
      // Try Unstructured API first
      if (process.env.UNSTRUCTURED_API_KEY) {
        return await this.parseFile(fileBuffer, filename, contentType);
      }
    } catch (error) {
      console.warn('Unstructured API failed, using fallback:', error);
    }

    // Fallback: treat as plain text
    return [{
      type: 'text',
      text: fallbackText,
      metadata: {
        filename,
        source: 'fallback',
      },
    }];
  }

  /**
   * Transform Unstructured elements to our format
   */
  private transformElements(elements: any[]): ParsedElement[] {
    return elements
      .filter(el => el.text && el.text.trim())
      .map(el => ({
        type: el.type || 'text',
        text: el.text.trim(),
        metadata: {
          pageNumber: el.metadata?.page_number,
          filename: el.metadata?.filename,
          ...el.metadata,
        },
      }));
  }

  /**
   * Group elements by type for better processing
   */
  groupByType(elements: ParsedElement[]): Record<string, ParsedElement[]> {
    return elements.reduce((groups, el) => {
      const type = el.type;
      if (!groups[type]) groups[type] = [];
      groups[type].push(el);
      return groups;
    }, {} as Record<string, ParsedElement[]>);
  }

  /**
   * Reconstruct document from elements with structure
   */
  reconstructDocument(elements: ParsedElement[]): string {
    const sections: string[] = [];
    let currentSection: string[] = [];

    for (const el of elements) {
      // Headers start new sections
      if (el.type === 'header' || el.type === 'title') {
        if (currentSection.length > 0) {
          sections.push(currentSection.join('\n\n'));
        }
        currentSection = [el.text];
      } else {
        currentSection.push(el.text);
      }
    }

    // Add last section
    if (currentSection.length > 0) {
      sections.push(currentSection.join('\n\n'));
    }

    return sections.join('\n\n---\n\n');
  }
}

// Singleton instance
let parserInstance: UnstructuredParser | null = null;

export function getUnstructuredParser(options?: UnstructuredOptions): UnstructuredParser {
  if (!parserInstance) {
    parserInstance = new UnstructuredParser(options);
  }
  return parserInstance;
}
