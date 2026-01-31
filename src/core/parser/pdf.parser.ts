import type { DocumentParser, ParsedDocument } from './parser.interface';
import type { PdfMetadata } from '../../models/types';
import { getLogger } from '../../utils/logger';

const logger = getLogger().child({ module: 'PdfParser' });

/**
 * Parser for PDF documents
 * Extracts text content and metadata from PDF files
 */
export class PdfParser implements DocumentParser {
  async parse(input: Buffer | string): Promise<ParsedDocument> {
    try {
      // Dynamic import to avoid loading if not needed
      const pdfParse = await import('pdf-parse');
      const data = await pdfParse.default(input as Buffer);

      const metadata: PdfMetadata = {
        pageCount: data.numpages,
        author: data.info?.Author || undefined,
        title: data.info?.Title || undefined,
        subject: data.info?.Subject || undefined,
        keywords: data.info?.Keywords || undefined,
        creator: data.info?.Creator || undefined,
        producer: data.info?.Producer || undefined,
        creationDate: data.info?.CreationDate || undefined,
        modificationDate: data.info?.ModDate || undefined,
      };

      logger.debug({ 
        pages: metadata.pageCount,
        title: metadata.title 
      }, 'PDF parsed successfully');

      return {
        content: data.text,
        metadata,
        title: metadata.title,
      };
    } catch (error) {
      logger.error({ error }, 'Failed to parse PDF');
      throw new Error(`PDF parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  canParse(input: Buffer | string, fileName?: string): boolean {
    // Check by file extension
    if (fileName) {
      const ext = fileName.toLowerCase();
      if (ext.endsWith('.pdf')) return true;
    }

    // Check by PDF magic number: %PDF
    if (input instanceof Buffer) {
      return input.slice(0, 4).toString('ascii') === '%PDF';
    }

    return false;
  }
}
