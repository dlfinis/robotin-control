import type { DocumentParser, ParsedDocument } from './parser.interface';
import type { DocxMetadata } from '../../models/types';
import { getLogger } from '../../utils/logger';

const logger = getLogger().child({ module: 'DocxParser' });

/**
 * Parser for Microsoft Word documents (.docx)
 * Extracts text content and metadata from DOCX files
 */
export class DocxParser implements DocumentParser {
  async parse(input: Buffer | string): Promise<ParsedDocument> {
    try {
      // Dynamic import to avoid loading if not needed
      const mammoth = await import('mammoth');
      
      const result = await mammoth.extractRawText({
        buffer: input as Buffer,
      });

      const metadata: DocxMetadata = {
        wordCount: this.estimateWordCount(result.value),
        hasImages: false, // mammoth doesn't expose this easily
        styleCount: 0, // Would need more complex parsing
      };

      logger.debug({ wordCount: metadata.wordCount }, 'DOCX parsed successfully');

      return {
        content: result.value,
        metadata,
      };
    } catch (error) {
      logger.error({ error }, 'Failed to parse DOCX');
      throw new Error(`DOCX parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  canParse(input: Buffer | string, fileName?: string): boolean {
    // Check by file extension
    if (fileName) {
      const ext = fileName.toLowerCase();
      if (ext.endsWith('.docx')) return true;
    }

    // Check by DOCX magic number: PK (ZIP format)
    if (input instanceof Buffer) {
      // DOCX is a ZIP file, starts with PK
      return input.slice(0, 2).toString('hex') === '504b';
    }

    return false;
  }

  private estimateWordCount(text: string): number {
    return text.split(/\s+/).filter(w => w.length > 0).length;
  }
}
