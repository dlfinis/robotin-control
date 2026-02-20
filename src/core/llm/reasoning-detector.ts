import { getLogger } from '../../utils/logger';

const logger = getLogger().child({ module: 'ReasoningDetector' });

/**
 * Types of reasoning complexity
 */
export type ReasoningType = 
  | 'comparison'      // Compare X vs Y
  | 'causal'          // Why, root cause analysis
  | 'procedural'      // Step-by-step debugging
  | 'evaluative'      // Trade-offs, pros/cons
  | 'conditional'     // If-then scenarios
  | 'integrative'     // Synthesize multiple sources
  | 'diagnostic'      // Troubleshooting
  | 'simple';         // Direct lookup

/**
 * Reasoning requirement analysis
 */
export interface ReasoningAnalysis {
  needsThinking: boolean;
  reasoningType: ReasoningType;
  confidence: number; // 0-1
  complexityScore: number; // 0-10
  indicators: string[];
  suggestedModel: 'thinking' | 'standard';
}

/**
 * Detects if a query requires thinking/reasoning capabilities
 */
export class ReasoningDetector {
  /**
   * Pattern definitions for reasoning detection
   */
  private patterns: Array<{
    type: ReasoningType;
    patterns: RegExp[];
    weight: number;
    description: string;
  }> = [
    {
      type: 'comparison',
      weight: 3,
      description: 'Comparing alternatives',
      patterns: [
        /\b(compare|versus|vs|difference between|differences between)\b/i,
        /\b(similarities|contrast|pros? and cons?|advantages?|disadvantages?)\b/i,
        /\b(better than|worse than|superior to|inferior to)\b/i,
        /\b(which is (better|best|more|less)|which one)\b/i,
        /\b(alternative|alternatives to)\b/i,
      ],
    },
    {
      type: 'causal',
      weight: 3,
      description: 'Cause and effect analysis',
      patterns: [
        /\b(why|what causes|what caused|reason for|reasons for)\b/i,
        /\b(how come|what is the cause|root cause)\b/i,
        /\b(explain why|understand why)\b/i,
        /\b(what leads to|what results in)\b/i,
        /\b(what is the relationship between.*and)\b/i,
      ],
    },
    {
      type: 'procedural',
      weight: 2,
      description: 'Step-by-step process',
      patterns: [
        /\b(how (do|can|to)|steps? (to|for)|guide (to|for)|tutorial)\b/i,
        /\b(process of|workflow|procedure|methodology)\b/i,
        /\b(step by step|walk me through)\b/i,
        /\b(implementation|implementing)\b/i,
        /\b(sequence of|order of operations)\b/i,
      ],
    },
    {
      type: 'evaluative',
      weight: 3,
      description: 'Evaluation and judgment',
      patterns: [
        /\b(trade-offs?|tradeoffs?|compromise|balance between)\b/i,
        /\b(should we|is it better to|would it be)\b/i,
        /\b(recommend|suggestion|advise|best practice)\b/i,
        /\b(evaluate|assessment|analysis of)\b/i,
        /\b(what are the implications|consequences)\b/i,
      ],
    },
    {
      type: 'conditional',
      weight: 2,
      description: 'Conditional scenarios',
      patterns: [
        /\b(if.*then|what if|suppose|assuming|in case of)\b/i,
        /\b(scenario|scenarios|hypothetical|hypothesis)\b/i,
        /\b(would happen|could happen|might happen)\b/i,
        /\b(depends on|contingent on|based on)\b/i,
        /\b(what happens when|what would be)\b/i,
      ],
    },
    {
      type: 'integrative',
      weight: 3,
      description: 'Synthesize multiple sources',
      patterns: [
        /\b(summarize|synthesis|overview of|big picture)\b/i,
        /\b(connect|relationships between|how do.*relate)\b/i,
        /\b(architecture|system design|overall structure)\b/i,
        /\b(integrate|combine|bring together)\b/i,
        /\b(holistic|comprehensive|complete view)\b/i,
      ],
    },
    {
      type: 'diagnostic',
      weight: 4,
      description: 'Problem diagnosis',
      patterns: [
        /\b(debug|troubleshoot|fix|solve|resolv(e|ing))\b/i,
        /\b(error|bug|issue|problem|failure|crash)\b/i,
        /\b(not working|doesn't work|broken|failing)\b/i,
        /\b(what is wrong|what went wrong)\b/i,
        /\b(diagnose|investigate|figure out why)\b/i,
      ],
    },
  ];

  /**
   * Analyze query to determine reasoning requirements
   */
  analyze(query: string): ReasoningAnalysis {
    const normalizedQuery = query.toLowerCase().trim();
    const indicators: string[] = [];
    let totalWeight = 0;
    let detectedType: ReasoningType = 'simple';
    let maxConfidence = 0;

    // Check each pattern category
    for (const category of this.patterns) {
      let categoryMatches = 0;
      
      for (const pattern of category.patterns) {
        if (pattern.test(normalizedQuery)) {
          categoryMatches++;
          indicators.push(`Matched: ${pattern.source}`);
        }
      }

      if (categoryMatches > 0) {
        const categoryScore = categoryMatches * category.weight;
        totalWeight += categoryScore;
        
        // Track the highest confidence type
        const confidence = Math.min(1, categoryMatches / category.patterns.length);
        if (confidence > maxConfidence) {
          maxConfidence = confidence;
          detectedType = category.type;
        }
      }
    }

    // Additional heuristics
    const complexityHeuristics = this.calculateComplexityHeuristics(normalizedQuery);
    totalWeight += complexityHeuristics.score;
    indicators.push(...complexityHeuristics.indicators);

    // Calculate final scores
    const complexityScore = Math.min(10, totalWeight);
    const confidence = Math.min(1, maxConfidence + (complexityScore / 20));
    
    // Determine if thinking is needed
    const needsThinking = complexityScore >= 4 || detectedType === 'diagnostic';
    
    const result: ReasoningAnalysis = {
      needsThinking,
      reasoningType: detectedType,
      confidence,
      complexityScore,
      indicators,
      suggestedModel: needsThinking ? 'thinking' : 'standard',
    };

    logger.debug({
      query: normalizedQuery.slice(0, 100),
      ...result,
    }, 'Reasoning analysis completed');

    return result;
  }

  /**
   * Calculate complexity based on query structure
   */
  private calculateComplexityHeuristics(query: string): { score: number; indicators: string[] } {
    let score = 0;
    const indicators: string[] = [];

    // Query length (longer queries tend to be more complex)
    const wordCount = query.split(/\s+/).length;
    if (wordCount > 20) {
      score += 1;
      indicators.push('Long query (>20 words)');
    }
    if (wordCount > 40) {
      score += 1;
      indicators.push('Very long query (>40 words)');
    }

    // Multiple questions
    const questionCount = (query.match(/\?/g) || []).length;
    if (questionCount > 1) {
      score += questionCount;
      indicators.push(`Multiple questions (${questionCount})`);
    }

    // Multiple conjunctions (indicates complex relationships)
    const conjunctions = (query.match(/\b(and|or|but|however|although|while|whereas)\b/g) || []).length;
    if (conjunctions > 2) {
      score += 1;
      indicators.push('Multiple conjunctions');
    }

    // Technical depth indicators
    const technicalTerms = [
      /\b(architecture|implementation|configuration|integration)\b/,
      /\b(performance|scalability|security|optimization)\b/,
      /\b(database|api|microservice|deployment)\b/,
    ];
    const techMatches = technicalTerms.filter(p => p.test(query)).length;
    if (techMatches >= 2) {
      score += 1;
      indicators.push('Multiple technical domains');
    }

    // Ambiguity indicators
    const ambiguousTerms = /\b(it|this|that|they|them)\b/g;
    const ambiguousCount = (query.match(ambiguousTerms) || []).length;
    if (ambiguousCount > 2) {
      score += 1;
      indicators.push('Ambiguous references');
    }

    return { score, indicators };
  }

  /**
   * Get explanation for why thinking was recommended
   */
  getExplanation(analysis: ReasoningAnalysis): string {
    if (!analysis.needsThinking) {
      return 'Query appears to be a direct lookup or simple question that does not require step-by-step reasoning.';
    }

    const explanations: Record<ReasoningType, string> = {
      comparison: 'This query involves comparing alternatives, which benefits from structured analysis of options.',
      causal: 'This query asks about causes or reasons, requiring step-by-step analysis of relationships.',
      procedural: 'This query asks for a process or methodology, which can be better explained with structured reasoning.',
      evaluative: 'This query involves judgment or recommendations, benefiting from careful consideration of trade-offs.',
      conditional: 'This query involves hypothetical scenarios that require exploring different possibilities.',
      integrative: 'This query requires synthesizing information from multiple sources into a coherent picture.',
      diagnostic: 'This query involves troubleshooting or debugging, which greatly benefits from systematic reasoning.',
      simple: 'Despite initial analysis, this query appears straightforward.',
    };

    return explanations[analysis.reasoningType];
  }
}

// Singleton instance
let detectorInstance: ReasoningDetector | null = null;

export function getReasoningDetector(): ReasoningDetector {
  if (!detectorInstance) {
    detectorInstance = new ReasoningDetector();
  }
  return detectorInstance;
}
