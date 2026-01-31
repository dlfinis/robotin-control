import type { DocumentParser, ParsedDocument } from './parser.interface';
import type { CsvMetadata } from '../../models/types';
import { getLogger } from '../../utils/logger';

const logger = getLogger().child({ module: 'CsvParser' });

/**
 * Parser for CSV files
 * Converts tabular data to structured text format
 */
export class CsvParser implements DocumentParser {
  async parse(input: Buffer | string): Promise<ParsedDocument> {
    try {
      const content = input instanceof Buffer ? input.toString('utf-8') : input;
      
      // Dynamic import to avoid loading if not needed
      const { parse } = await import('csv-parse/sync');
      
      const records = parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, string>[];

      if (records.length === 0) {
        return {
          content: '',
          metadata: {
            rowCount: 0,
            columnCount: 0,
            columns: [],
          },
        };
      }

      const columns = Object.keys(records[0]);
      
      // Convert CSV to readable text format
      const lines: string[] = [];
      lines.push(`CSV Data: ${records.length} rows, ${columns.length} columns`);
      lines.push(`Columns: ${columns.join(', ')}`);
      lines.push('');

      // Add each row as structured text
      for (let i = 0; i < Math.min(records.length, 1000); i++) {
        const row = records[i];
        lines.push(`Row ${i + 1}:`);
        for (const col of columns) {
          lines.push(`  ${col}: ${row[col] || '(empty)'}`);
        }
        lines.push('');
      }

      if (records.length > 1000) {
        lines.push(`... and ${records.length - 1000} more rows`);
      }

      const metadata: CsvMetadata = {
        rowCount: records.length,
        columnCount: columns.length,
        columns,
      };

      logger.debug({ 
        rows: metadata.rowCount, 
        columns: metadata.columnCount 
      }, 'CSV parsed successfully');

      return {
        content: lines.join('\n'),
        metadata,
      };
    } catch (error) {
      logger.error({ error }, 'Failed to parse CSV');
      throw new Error(`CSV parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  canParse(input: Buffer | string, fileName?: string): boolean {
    // Check by file extension
    if (fileName) {
      const ext = fileName.toLowerCase();
      if (ext.endsWith('.csv')) return true;
    }

    // Try to detect CSV by content
    if (input instanceof Buffer) {
      const sample = input.slice(0, 1024).toString('utf-8');
      // Check for CSV-like structure (commas and newlines)
      const lines = sample.split('\n').filter(l => l.trim());
      if (lines.length >= 2) {
        const commaCount = lines[0].split(',').length;
        return commaCount >= 2 && lines.every(l => l.split(',').length === commaCount);
      }
    }

    return false;
  }
}
