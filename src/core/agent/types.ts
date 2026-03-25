/**
 * Agent Mode Types
 *
 * Type definitions for the intelligent agent system.
 *
 * @module Alfrederix/Agent
 */

import type { AIMessage, AITool, AIToolCall } from "@/core/ai/types";

/**
 * Agent task types
 */
export type AgentTaskType =
	| "analyze" // Deep analysis of documents
	| "synthesize" // Combine information from multiple sources
	| "compare" // Compare different documents or concepts
	| "research" // Research a topic across documents
	| "summarize" // Create summaries
	| "extract" // Extract specific information
	| "answer"; // Answer questions with reasoning

/**
 * Agent task definition
 */
export interface AgentTask {
	/** Unique task ID */
	id: string;
	/** Task type */
	type: AgentTaskType;
	/** User query/objective */
	query: string;
	/** Project context */
	projectId?: string;
	/** Additional context */
	context?: AgentContext;
	/** Specific tools to use */
	tools?: string[];
	/** Maximum steps allowed */
	maxSteps?: number;
	/** Whether to use reasoning */
	useReasoning?: boolean;
}

/**
 * Agent context
 */
export interface AgentContext {
	/** Previous conversation history */
	history?: AIMessage[];
	/** Document IDs to focus on */
	documentIds?: string[];
	/** Specific sections to analyze */
	sections?: string[];
	/** Additional metadata */
	metadata?: Record<string, unknown>;
}

/**
 * Agent execution step
 */
export interface AgentStep {
	/** Step ID */
	id: string;
	/** Step number */
	stepNumber: number;
	/** Step type */
	type: AgentStepType;
	/** Input to the step */
	input: unknown;
	/** Output from the step */
	output: unknown;
	/** Reasoning/thought process */
	reasoning?: string;
	/** Tool calls made */
	toolCalls?: AIToolCall[];
	/** Duration in ms */
	durationMs: number;
	/** Timestamp */
	timestamp: Date;
	/** Error if any */
	error?: string;
}

/**
 * Agent step types
 */
export type AgentStepType =
	| "plan" // Initial planning
	| "retrieve" // Document retrieval
	| "analyze" // Content analysis
	| "reason" // Reasoning/thinking
	| "tool_use" // Tool execution
	| "synthesize" // Information synthesis
	| "answer"; // Final answer generation

/**
 * Agent execution result
 */
export interface AgentResult {
	/** Task ID */
	taskId: string;
	/** Final answer */
	answer: string;
	/** All steps executed */
	steps: AgentStep[];
	/** Sources used */
	sources: AgentSource[];
	/** Confidence score (0-1) */
	confidence: number;
	/** Total execution time */
	totalDurationMs: number;
	/** Number of tokens used */
	tokensUsed?: number;
	/** Whether max steps was reached */
	maxStepsReached: boolean;
}

/**
 * Source used by agent
 */
export interface AgentSource {
	/** Document ID */
	documentId: string;
	/** Chunk ID */
	chunkId?: string;
	/** Content excerpt */
	excerpt: string;
	/** Relevance score */
	relevance: number;
	/** Source type */
	type: "document" | "tool" | "analysis";
}

/**
 * Agent tool interface
 */
export interface AgentTool {
	/** Tool name */
	name: string;
	/** Tool description */
	description: string;
	/** Tool schema */
	schema: AITool["function"];
	/** Execute the tool */
	execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
}

/**
 * Tool execution context
 */
export interface ToolContext {
	/** Project ID */
	projectId?: string;
	/** Document IDs in scope */
	documentIds?: string[];
	/** Previous tool results */
	previousResults?: unknown[];
	/** Original query */
	query?: string;
}

/**
 * Tool execution result
 */
export interface ToolResult {
	/** Success status */
	success: boolean;
	/** Result data */
	data?: unknown;
	/** Error message if failed */
	error?: string;
	/** Additional metadata */
	metadata?: Record<string, unknown>;
}

/**
 * Agent configuration
 */
export interface AgentConfig {
	/** Model to use */
	model?: string;
	/** Provider preference */
	provider?: string;
	/** Temperature */
	temperature?: number;
	/** Maximum steps */
	maxSteps?: number;
	/** Available tools */
	tools?: string[];
	/** Whether to stream steps */
	streamSteps?: boolean;
	/** Custom system prompt */
	systemPrompt?: string;
}

/**
 * Agent status
 */
export interface AgentStatus {
	/** Task ID */
	taskId: string;
	/** Current status */
	status: "pending" | "running" | "completed" | "failed" | "cancelled";
	/** Current step */
	currentStep?: number;
	/** Total steps */
	totalSteps?: number;
	/** Current step type */
	currentStepType?: AgentStepType;
	/** Progress percentage */
	progress: number;
	/** Start time */
	startedAt?: Date;
	/** Estimated completion */
	estimatedCompletion?: Date;
}

/**
 * Streaming chunk for agent execution
 */
export interface AgentStreamChunk {
	/** Chunk type */
	type:
		| "step_start"
		| "step_update"
		| "step_complete"
		| "thought"
		| "tool_call"
		| "answer"
		| "error"
		| "done";
	/** Step ID if applicable */
	stepId?: string;
	/** Step type if applicable */
	stepType?: AgentStepType;
	/** Content */
	content?: string;
	/** Tool call if applicable */
	toolCall?: AIToolCall;
	/** Progress percentage */
	progress?: number;
	/** Error if applicable */
	error?: string;
	/** Timestamp */
	timestamp: Date;
}

/**
 * Agent memory entry
 */
export interface AgentMemory {
	/** Task ID */
	taskId: string;
	/** Query */
	query: string;
	/** Key findings */
	findings: string[];
	/** Sources used */
	sources: AgentSource[];
	/** Timestamp */
	timestamp: Date;
}
