/**
 * State Definition for LangGraph Query Engine
 *
 * Define la estructura de estado que fluye a través del grafo.
 * Cada nodo recibe el estado completo y retorna actualizaciones parciales.
 */

import type { BaseMessage } from "@langchain/core/messages";

export interface Source {
	id: string;
	content: string;
	documentId: string;
	documentName: string;
	relevance: number;
	metadata?: Record<string, unknown>;
}

export interface ReasoningStep {
	stepNumber: number;
	action: "retrieve" | "analyze" | "synthesize" | "verify" | string;
	thought: string;
	query?: string;
	confidence: number;
	partialConclusion?: string;
	sources: Source[];
	timestamp: number;
}

export interface QueryState {
	// Input
	query: string;
	projectId: string;
	sessionId?: string;

	// Context
	messages: BaseMessage[];

	// Retrieval results
	sources: Source[];
	retrievedChunks: string[];

	// Analysis
	intent?: string;
	keywords?: string[];
	needsMoreContext?: boolean;

	// Reasoning
	reasoningSteps: ReasoningStep[];
	currentStep: number;

	// Output
	answer: string;
	confidence: number;

	// Metadata
	startTime: number;
	endTime?: number;
	error?: string;

	// Human-in-the-loop
	humanFeedback?: string;
	awaitingHumanInput?: boolean;
}

/**
 * Estado inicial para el grafo
 */
export function createInitialState(query: string, projectId: string): QueryState {
	return {
		query,
		projectId,
		messages: [],
		sources: [],
		retrievedChunks: [],
		reasoningSteps: [],
		currentStep: 0,
		answer: "",
		confidence: 0,
		startTime: Date.now(),
	};
}

/**
 * Channels para el grafo
 * Definen cómo se actualiza el estado
 */
export const queryStateChannels = {
	query: {
		value: (x: string, y: string) => y ?? x,
		default: () => "",
	},
	projectId: {
		value: (x: string, y: string) => y ?? x,
		default: () => "",
	},
	sources: {
		value: (x: Source[], y: Source[]) => [...x, ...(y || [])],
		default: () => [],
	},
	retrievedChunks: {
		value: (x: string[], y: string[]) => [...x, ...(y || [])],
		default: () => [],
	},
	reasoningSteps: {
		value: (x: ReasoningStep[], y: ReasoningStep[]) => [...x, ...(y || [])],
		default: () => [],
	},
	currentStep: {
		value: (x: number, y: number) => y ?? x,
		default: () => 0,
	},
	answer: {
		value: (x: string, y: string) => y ?? x,
		default: () => "",
	},
	confidence: {
		value: (x: number, y: number) => y ?? x,
		default: () => 0,
	},
	error: {
		value: (x: string | undefined, y: string | undefined) => y ?? x,
		default: () => undefined,
	},
};
