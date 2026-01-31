import type { DocumentParser, ParsedDocument } from './parser.interface';
import type { JsonMetadata } from '../../models/types';
import { getLogger } from '../../utils/logger';

const logger = getLogger().child({ module: 'JsonParser' });

/**
 * Parser for JSON files
 * Converts JSON data to readable text format
 */
export class JsonParser implements DocumentParser {
  async parse(input: Buffer | string): Promise<ParsedDocument> {
    try {
      const content = input instanceof Buffer ? input.toString('utf-8') : input;
      const data = JSON.parse(content);

      const metadata: JsonMetadata = {
        isArray: Array.isArray(data),
        topLevelKeys: Array.isArray(data) ? [] : Object.keys(data),
        itemCount: Array.isArray(data) ? data.length : 0,
        depth: this.calculateDepth(data),
      };

      // Convert JSON to readable text
      const textContent = this.jsonToText(data);

      logger.debug({ 
        isArray: metadata.isArray,
        keys: metadata.topLevelKeys.length,
        depth: metadata.depth,
      }, 'JSON parsed successfully');

      return {
        content: textContent,
        metadata,
      };
    } catch (error) {
      logger.error({ error }, 'Failed to parse JSON');
      throw new Error(`JSON parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  canParse(input: Buffer | string, fileName?: string): boolean {
    // Check by file extension
    if (fileName) {
      const ext = fileName.toLowerCase();
      if (ext.endsWith('.json')) return true;
    }

    // Try to parse as JSON
    try {
      const content = input instanceof Buffer 
        ? input.slice(0, 1024).toString('utf-8') 
        : input.slice(0, 1024);
      JSON.parse(content);
      return true;
    } catch {
      return false;
    }
  }

  private jsonToText(data: unknown, prefix: string = '', depth: number = 0): string {
    const indent = '  '.repeat(depth);
    const lines: string[] = [];

    if (data === null) {
      return `${prefix}: null`;
    }

    if (typeof data === 'object' && !Array.isArray(data)) {
      const obj = data as Record<string, unknown>;
      if (prefix) {
        lines.push(`${prefix}:`);
      }
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'object' && value !== null) {
          lines.push(this.jsonToText(value, `${indent}${key}`, depth + 1));
        } else {
          lines.push(`${indent}${key}: ${value}`);
        }
      }
    } else if (Array.isArray(data)) {
      if (prefix) {
        lines.push(`${prefix} (${data.length} items):`);
      }
      for (let i = 0; i < Math.min(data.length, 100); i++) {
        const item = data[i];
        if (typeof item === 'object' && item !== null) {
          lines.push(`${indent}[${i}]:`);
          lines.push(this.jsonToText(item, '', depth + 1));
        } else {
          lines.push(`${indent}[${i}]: ${item}`);
        }
      }
      if (data.length > 100) {
        lines.push(`${indent}... and ${data.length - 100} more items`);
      }
    } else {
      return `${prefix}: ${data}`;
    }

    return lines.join('\n');
  }

  private calculateDepth(data: unknown, currentDepth: number = 0): number {
    if (typeof data !== 'object' || data === null) {
      return currentDepth;
    }

    if (Array.isArray(data)) {
      if (data.length === 0) return currentDepth;
      return Math.max(...data.map(item => this.calculateDepth(item, currentDepth + 1)));
    }

    const values = Object.values(data);
    if (values.length === 0) return currentDepth;
    return Math.max(...values.map(v => this.calculateDepth(v, currentDepth + 1)));
  }
}
