/**
 * Feedback Types for Frontend
 */

export type FeedbackRating = "positive" | "negative";

export type FeedbackIssue =
  | "hallucination"
  | "incomplete"
  | "inaccurate"
  | "outdated"
  | "unclear"
  | "too_verbose"
  | "other";

export interface FeedbackEntry {
  id: string;
  queryId: string;
  projectId?: string;
  query: string;
  response: string;
  rating: FeedbackRating;
  issues?: FeedbackIssue[];
  comment?: string;
  model?: string;
  processingTimeMs?: number;
  timestamp: Date;
}

export interface FeedbackFilter {
  projectId?: string;
  rating?: FeedbackRating;
  issue?: FeedbackIssue;
  dateRange?: {
    start: Date;
    end: Date;
  };
  limit?: number;
}

export interface FeedbackStats {
  totalEntries: number;
  positiveCount: number;
  negativeCount: number;
  satisfactionScore: number;
  averageResponseTime?: number;
  issueFrequency: Record<FeedbackIssue, number>;
  trend: {
    period: string;
    score: number;
  }[];
}

export interface OptimizationSuggestion {
  id: string;
  type: "model_change" | "prompt_improvement" | "chunking_adjustment" | "document_update" | "retrieval_tuning";
  description: string;
  impact: "low" | "medium" | "high";
  affectedQueries?: string[];
  createdAt: Date;
  applied?: boolean;
}

export const FEEDBACK_ISSUES: { value: FeedbackIssue; label: string; description: string }[] = [
  {
    value: "hallucination",
    label: "Hallucination",
    description: "The answer contains information not present in the documents",
  },
  {
    value: "incomplete",
    label: "Incomplete",
    description: "The answer is missing important information",
  },
  {
    value: "inaccurate",
    label: "Inaccurate",
    description: "The answer contains factual errors",
  },
  {
    value: "outdated",
    label: "Outdated",
    description: "The information is outdated or no longer valid",
  },
  {
    value: "unclear",
    label: "Unclear",
    description: "The answer is confusing or hard to understand",
  },
  {
    value: "too_verbose",
    label: "Too Verbose",
    description: "The answer is unnecessarily long",
  },
  {
    value: "other",
    label: "Other",
    description: "Other issue not listed above",
  },
];

export interface FeedbackExportOptions {
  format: "json" | "csv" | "markdown";
  projectId?: string;
  dateRange?: {
    start: Date;
    end: Date;
  };
}
