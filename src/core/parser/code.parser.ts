import type { DocumentParser, ParsedDocument } from './parser.interface';
import type { CodeMetadata } from '../../models/types';
import { getLogger } from '../../utils/logger';

const logger = getLogger().child({ module: 'CodeParser' });

/**
 * Supported programming languages
 */
const LANGUAGE_MAP: Record<string, string> = {
  // JavaScript/TypeScript
  '.js': 'javascript',
  '.jsx': 'jsx',
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  // Python
  '.py': 'python',
  '.pyx': 'cython',
  '.ipynb': 'jupyter',
  // Web
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.scss': 'scss',
  '.sass': 'sass',
  '.less': 'less',
  // Backend
  '.java': 'java',
  '.kt': 'kotlin',
  '.scala': 'scala',
  '.go': 'go',
  '.rs': 'rust',
  '.rb': 'ruby',
  '.php': 'php',
  // C-family
  '.c': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.h': 'c',
  '.hpp': 'cpp',
  '.cs': 'csharp',
  // Functional
  '.fs': 'fsharp',
  '.fsx': 'fsharp',
  '.hs': 'haskell',
  '.elm': 'elm',
  '.clj': 'clojure',
  '.cljs': 'clojurescript',
  // Mobile
  '.swift': 'swift',
  '.dart': 'dart',
  // Shell/Config
  '.sh': 'bash',
  '.bash': 'bash',
  '.zsh': 'zsh',
  '.fish': 'fish',
  '.ps1': 'powershell',
  '.sql': 'sql',
  // Data/Config
  '.xml': 'xml',
  '.toml': 'toml',
  '.ini': 'ini',
  '.cfg': 'ini',
  '.env': 'dotenv',
  '.graphql': 'graphql',
  '.gql': 'graphql',
  // Documentation
  '.tex': 'latex',
  '.bib': 'bibtex',
  // Other
  '.lua': 'lua',
  '.r': 'r',
  '.pl': 'perl',
  '.ex': 'elixir',
  '.exs': 'elixir',
  '.erl': 'erlang',
  '.ml': 'ocaml',
  '.nim': 'nim',
  '.zig': 'zig',
  '.v': 'v',
  '.sol': 'solidity',
};

/**
 * Parser for source code files
 * Extracts code structure and metadata
 */
export class CodeParser implements DocumentParser {
  async parse(input: Buffer | string): Promise<ParsedDocument> {
    const content = input instanceof Buffer ? input.toString('utf-8') : input;
    
    // Language will be set by the factory based on extension
    const metadata: CodeMetadata = {
      language: 'unknown',
      lineCount: content.split('\n').length,
      estimatedComplexity: this.estimateComplexity(content),
      hasComments: this.hasComments(content),
      hasTests: this.hasTests(content),
    };

    logger.debug({ 
      language: metadata.language,
      lines: metadata.lineCount,
    }, 'Code file parsed');

    return {
      content,
      metadata,
    };
  }

  canParse(input: Buffer | string, fileName?: string): boolean {
    if (!fileName) return false;
    
    const ext = fileName.toLowerCase();
    return Object.keys(LANGUAGE_MAP).some(key => ext.endsWith(key));
  }

  /**
   * Get language from file extension
   */
  static getLanguage(fileName: string): string {
    const ext = fileName.toLowerCase();
    for (const [suffix, lang] of Object.entries(LANGUAGE_MAP)) {
      if (ext.endsWith(suffix)) return lang;
    }
    return 'unknown';
  }

  /**
   * Get all supported extensions
   */
  static getSupportedExtensions(): string[] {
    return Object.keys(LANGUAGE_MAP);
  }

  private estimateComplexity(content: string): 'low' | 'medium' | 'high' {
    const lines = content.split('\n').length;
    const functions = (content.match(/function|def|fn|func\s+/g) || []).length;
    const classes = (content.match(/class\s+/g) || []).length;
    
    const score = lines / 100 + functions + classes * 2;
    
    if (score > 50) return 'high';
    if (score > 20) return 'medium';
    return 'low';
  }

  private hasComments(content: string): boolean {
    // Check for common comment patterns
    return /(\/\/|#|\/\*|<!--|%{2,}|-{2,})/.test(content);
  }

  private hasTests(content: string): boolean {
    // Check for common test patterns
    const testPatterns = [
      /describe\s*\(/,
      /it\s*\(/,
      /test\s*\(/,
      /Test\s*\{/,
      /@Test/,
      /def test_/,
      /func Test/,
    ];
    return testPatterns.some(p => p.test(content));
  }
}
