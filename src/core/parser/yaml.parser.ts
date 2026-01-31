import type { DocumentParser, ParsedDocument } from './parser.interface';
import type { YamlMetadata } from '../../models/types';
import { getLogger } from '../../utils/logger';

const logger = getLogger().child({ module: 'YamlParser' });

/**
 * Parser for YAML files
 * Converts YAML data to readable text format
 */
export class YamlParser implements DocumentParser {
  async parse(input: Buffer | string): Promise<ParsedDocument> {
    try {
      const content = input instanceof Buffer ? input.toString('utf-8') : input;
      
      // Dynamic import to avoid loading if not needed
      const yaml = await import('js-yaml');
      const data = yaml.load(content);

      const metadata: YamlMetadata = {
        documentCount: this.countDocuments(content),
        isKubernetes: this.isKubernetesManifest(data),
        isDockerCompose: this.isDockerCompose(data),
        isGitHubActions: this.isGitHubActions(content),
      };

      // Convert YAML to readable text
      const textContent = this.yamlToText(data);

      logger.debug({ 
        documents: metadata.documentCount,
        kubernetes: metadata.isKubernetes,
      }, 'YAML parsed successfully');

      return {
        content: textContent,
        metadata,
      };
    } catch (error) {
      logger.error({ error }, 'Failed to parse YAML');
      throw new Error(`YAML parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  canParse(input: Buffer | string, fileName?: string): boolean {
    // Check by file extension
    if (fileName) {
      const ext = fileName.toLowerCase();
      if (ext.endsWith('.yaml') || ext.endsWith('.yml')) return true;
    }

    // Try to detect YAML by content patterns
    if (input instanceof Buffer) {
      const sample = input.slice(0, 1024).toString('utf-8');
      // YAML indicators: key: value, - list, --- document start
      return /^---\s*$/m.test(sample) || 
             /^[a-zA-Z_][a-zA-Z0-9_]*:\s/m.test(sample) ||
             /^-\s+/m.test(sample);
    }

    return false;
  }

  private yamlToText(data: unknown, prefix: string = '', depth: number = 0): string {
    const indent = '  '.repeat(depth);
    const lines: string[] = [];

    if (data === null || data === undefined) {
      return `${prefix}: (empty)`;
    }

    if (typeof data === 'object' && !Array.isArray(data)) {
      const obj = data as Record<string, unknown>;
      if (prefix && Object.keys(obj).length > 0) {
        lines.push(`${prefix}:`);
      }
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'object' && value !== null) {
          lines.push(this.yamlToText(value, `${indent}${key}`, depth + 1));
        } else {
          lines.push(`${indent}${key}: ${value}`);
        }
      }
    } else if (Array.isArray(data)) {
      if (prefix) {
        lines.push(`${prefix} (${data.length} items):`);
      }
      for (let i = 0; i < data.length; i++) {
        const item = data[i];
        if (typeof item === 'object' && item !== null) {
          lines.push(`${indent}- Item ${i + 1}:`);
          lines.push(this.yamlToText(item, '', depth + 1));
        } else {
          lines.push(`${indent}- ${item}`);
        }
      }
    } else {
      return `${prefix}: ${data}`;
    }

    return lines.join('\n');
  }

  private countDocuments(content: string): number {
    const matches = content.match(/^---\s*$/gm);
    return matches ? matches.length : 1;
  }

  private isKubernetesManifest(data: unknown): boolean {
    if (typeof data !== 'object' || data === null) return false;
    const obj = data as Record<string, unknown>;
    return obj.apiVersion !== undefined && obj.kind !== undefined;
  }

  private isDockerCompose(data: unknown): boolean {
    if (typeof data !== 'object' || data === null) return false;
    const obj = data as Record<string, unknown>;
    return obj.services !== undefined && typeof obj.services === 'object';
  }

  private isGitHubActions(content: string): boolean {
    return content.includes('on:') && 
           (content.includes('jobs:') || content.includes('steps:'));
  }
}
