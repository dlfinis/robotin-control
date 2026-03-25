/**
 * Agent Mode
 *
 * Intelligent task execution with tool use and reasoning.
 * Implements ReAct (Reasoning + Acting) pattern.
 *
 * @module Alfrederix/Agent
 */

import { getAIService } from "@/core/ai";
import type { AIChatOptions, AIMessage, AITool } from "@/core/ai/types";
import { getLogger } from "@/utils/logger";
import { getAgentToolRegistry } from "./tool-registry";
import type {
	AgentConfig,
	AgentMemory,
	AgentResult,
	AgentSource,
	AgentStatus,
	AgentStep,
	AgentStepType,
	AgentStreamChunk,
	AgentTask,
} from "./types";

const logger = getLogger().child({ module: "AgentMode" });

/**
 * System prompt for the agent
 */
const DEFAULT_SYSTEM_PROMPT = `You are an intelligent AI assistant with access to tools.
Your goal is to help users by:
1. Understanding their request
2. Planning the best approach
3. Using available tools when needed
4. Providing clear, accurate answers

When using tools:
- Choose the right tool for the task
- Provide clear parameters
- Interpret results accurately
- Combine information from multiple sources if needed

Always think step by step and explain your reasoning.`;

/**
 * Agent Mode
 *
 * Implements intelligent task execution with:
 * - Tool use
 * - Multi-step reasoning
 * - Streaming support
 * - Memory/context management
 */
export class AgentMode {
	private config: Required<AgentConfig>;
	private aiService = getAIService();
	private toolRegistry = getAgentToolRegistry();
	private memory: AgentMemory[] = [];
	private activeTasks = new Map<string, AgentStatus>();

	constructor(config: AgentConfig = {}) {
		this.config = {
			model: config.model || "",
			provider: config.provider || "",
			temperature: config.temperature ?? 0.3,
			maxSteps: config.maxSteps || 10,
			tools: config.tools || ["retrieve", "calculate", "analyze"],
			streamSteps: config.streamSteps ?? false,
			systemPrompt: config.systemPrompt || DEFAULT_SYSTEM_PROMPT,
		};
	}

	/**
	 * Execute a task
	 */
	async execute(task: AgentTask): Promise<AgentResult> {
		// Validation
		if (!task.id || task.id.trim() === "") {
			throw new Error("Task id is required");
		}
		if (!task.query || task.query.trim() === "") {
			throw new Error("Task query is required");
		}

		const startTime = Date.now();
		const taskId = task.id;

		logger.info({ taskId, type: task.type, query: task.query }, "Starting agent task");

		// Initialize task status
		this.activeTasks.set(taskId, {
			taskId,
			status: "running",
			currentStep: 0,
			progress: 0,
			startedAt: new Date(),
		});

		const steps: AgentStep[] = [];
		const sources: AgentSource[] = [];

		try {
			// Step 1: Planning
			const planStep = await this.createPlanStep(task);
			steps.push(planStep);

			let stepCount = 1;
			let shouldContinue = true;
			let finalAnswer = "";

			// Execute steps iteratively
			while (shouldContinue && stepCount < (task.maxSteps || this.config.maxSteps)) {
				const stepStartTime = Date.now();

				// Determine next action
				const action = await this.determineNextAction(task, steps);

				if (action.type === "answer") {
					// Generate final answer
					const answerStep = await this.generateAnswer(task, steps, action.content);
					steps.push(answerStep);
					finalAnswer = answerStep.output as string;
					shouldContinue = false;
				} else if (action.type === "tool_call") {
					// Execute tool
					const toolStep = await this.executeToolStep(
						task,
						action.toolName,
						action.toolArgs,
						stepCount,
					);
					steps.push(toolStep);

					// Extract sources from tool results
					if (toolStep.output && typeof toolStep.output === "object") {
						const output = toolStep.output as {
							results?: Array<{ documentId: string; content: string; score?: number }>;
						};
						if (output.results) {
							for (const result of output.results) {
								sources.push({
									documentId: result.documentId,
									excerpt: String(result.content).substring(0, 200),
									relevance: result.score || 0.8,
									type: "document",
								});
							}
						}
					}
				} else if (action.type === "reason") {
					// Reasoning step
					const reasonStep: AgentStep = {
						id: `${taskId}-step-${stepCount}`,
						stepNumber: stepCount,
						type: "reason",
						input: action.content,
						output: action.reasoning,
						reasoning: action.reasoning,
						durationMs: Date.now() - stepStartTime,
						timestamp: new Date(),
					};
					steps.push(reasonStep);
				}

				// Update progress
				stepCount++;
				this.updateTaskStatus(taskId, {
					currentStep: stepCount,
					progress: Math.min((stepCount / (task.maxSteps || this.config.maxSteps)) * 100, 95),
				});
			}

			// Check if max steps reached
			const maxStepsReached = stepCount >= (task.maxSteps || this.config.maxSteps);

			if (maxStepsReached && !finalAnswer) {
				// Generate answer from accumulated context
				const answerStep = await this.generateAnswer(task, steps);
				steps.push(answerStep);
				finalAnswer = answerStep.output as string;
			}

			// Calculate confidence based on sources and steps
			const confidence = this.calculateConfidence(steps, sources);

			// Update final status
			this.updateTaskStatus(taskId, {
				status: "completed",
				progress: 100,
			});

			const totalDuration = Date.now() - startTime;

			// Store in memory
			this.addToMemory({
				taskId,
				query: task.query,
				findings: [finalAnswer],
				sources,
				timestamp: new Date(),
			});

			logger.info(
				{ taskId, steps: stepCount, durationMs: totalDuration, confidence },
				"Agent task completed",
			);

			return {
				taskId,
				answer: finalAnswer,
				steps,
				sources,
				confidence,
				totalDurationMs: totalDuration,
				maxStepsReached,
			};
		} catch (error) {
			this.updateTaskStatus(taskId, {
				status: "failed",
			});

			logger.error({ taskId, error }, "Agent task failed");

			throw error;
		}
	}

	/**
	 * Execute task with streaming
	 */
	async *executeStream(task: AgentTask): AsyncIterable<AgentStreamChunk> {
		// This would implement streaming of agent steps
		// For now, yield final result
		const result = await this.execute(task);

		yield {
			type: "answer",
			content: result.answer,
			progress: 100,
			timestamp: new Date(),
		};

		yield {
			type: "done",
			timestamp: new Date(),
		};
	}

	/**
	 * Get task status
	 */
	getStatus(taskId: string): AgentStatus | undefined {
		return this.activeTasks.get(taskId);
	}

	/**
	 * Cancel task
	 */
	cancelTask(taskId: string): boolean {
		const status = this.activeTasks.get(taskId);
		if (status && status.status === "running") {
			this.updateTaskStatus(taskId, { status: "cancelled" });
			return true;
		}
		return false;
	}

	/**
	 * Get agent memory
	 */
	getMemory(): AgentMemory[] {
		return this.memory;
	}

	/**
	 * Clear memory
	 */
	clearMemory(): void {
		this.memory = [];
	}

	/**
	 * Create initial planning step
	 */
	private async createPlanStep(task: AgentTask): Promise<AgentStep> {
		const startTime = Date.now();

		const messages: AIMessage[] = [
			{ role: "system", content: this.config.systemPrompt },
			{
				role: "user",
				content: `Task: ${task.query}\n\nCreate a brief plan for how you will approach this task. What steps will you take?`,
			},
		];

		const response = await this.aiService.chat(messages, {
			temperature: this.config.temperature,
			maxTokens: 500,
		});

		return {
			id: `${task.id}-plan`,
			stepNumber: 0,
			type: "plan",
			input: task.query,
			output: response.content,
			reasoning: response.content,
			durationMs: Date.now() - startTime,
			timestamp: new Date(),
		};
	}

	/**
	 * Determine next action based on context
	 */
	private async determineNextAction(
		task: AgentTask,
		previousSteps: AgentStep[],
	): Promise<
		| { type: "tool_call"; toolName: string; toolArgs: Record<string, unknown> }
		| { type: "answer"; content?: string }
		| { type: "reason"; content: string; reasoning: string }
	> {
		const tools = this.toolRegistry.getMany(this.config.tools);
		const toolSchemas = tools.map((t) => ({
			name: t.name,
			description: t.description,
			parameters: t.schema.parameters,
		}));

		const context = this.buildContext(task, previousSteps);

		const messages: AIMessage[] = [
			{ role: "system", content: this.config.systemPrompt },
			{ role: "user", content: context },
			{
				role: "user",
				content: `Based on the above context, what should you do next?

Available tools:
${JSON.stringify(toolSchemas, null, 2)}

Respond with one of:
1. TOOL_CALL: { "tool": "name", "args": {...} }
2. ANSWER: { "answer": "your final answer" }
3. REASON: { "thought": "your reasoning process" }`,
			},
		];

		const response = await this.aiService.chat(messages, {
			temperature: this.config.temperature,
			maxTokens: 1000,
		});

		// Parse response to determine action
		const content = response.content.trim();

		// Try to parse as tool call
		if (content.includes("TOOL_CALL:")) {
			try {
				const jsonMatch = content.match(/\{[\s\S]*\}/);
				if (jsonMatch) {
					const parsed = JSON.parse(jsonMatch[0]);
					if (parsed.tool && parsed.args) {
						return { type: "tool_call", toolName: parsed.tool, toolArgs: parsed.args };
					}
				}
			} catch {
				// Fall through to other options
			}
		}

		// Try to parse as answer
		if (content.includes("ANSWER:")) {
			const answerMatch = content.match(/ANSWER:\s*(.+)/s);
			if (answerMatch) {
				return { type: "answer", content: answerMatch[1].trim() };
			}
		}

		// Default to reasoning
		return {
			type: "reason",
			content: task.query,
			reasoning: content,
		};
	}

	/**
	 * Execute a tool step
	 */
	private async executeToolStep(
		task: AgentTask,
		toolName: string,
		toolArgs: Record<string, unknown>,
		stepNumber: number,
	): Promise<AgentStep> {
		const startTime = Date.now();

		const tool = this.toolRegistry.get(toolName);
		if (!tool) {
			throw new Error(`Tool not found: ${toolName}`);
		}

		logger.debug({ toolName, stepNumber }, "Executing tool");

		const result = await tool.execute(toolArgs, {
			projectId: task.projectId,
			query: task.query,
		});

		const step: AgentStep = {
			id: `${task.id}-step-${stepNumber}`,
			stepNumber,
			type: "tool_use",
			input: { tool: toolName, args: toolArgs },
			output: result,
			durationMs: Date.now() - startTime,
			timestamp: new Date(),
		};

		if (!result.success) {
			step.error = result.error;
		}

		return step;
	}

	/**
	 * Generate final answer
	 */
	private async generateAnswer(
		task: AgentTask,
		steps: AgentStep[],
		content?: string,
	): Promise<AgentStep> {
		const startTime = Date.now();

		if (content) {
			// Use provided content
			return {
				id: `${task.id}-answer`,
				stepNumber: steps.length,
				type: "answer",
				input: task.query,
				output: content,
				durationMs: Date.now() - startTime,
				timestamp: new Date(),
			};
		}

		// Generate answer from context
		const context = this.buildContext(task, steps);

		const messages: AIMessage[] = [
			{ role: "system", content: this.config.systemPrompt },
			{ role: "user", content: context },
			{
				role: "user",
				content: `Based on all the information gathered, provide a comprehensive answer to the original question: "${task.query}"`,
			},
		];

		const response = await this.aiService.chat(messages, {
			temperature: 0.4,
			maxTokens: 2048,
		});

		return {
			id: `${task.id}-answer`,
			stepNumber: steps.length,
			type: "answer",
			input: task.query,
			output: response.content,
			durationMs: Date.now() - startTime,
			timestamp: new Date(),
		};
	}

	/**
	 * Build context from task and steps
	 */
	private buildContext(task: AgentTask, steps: AgentStep[]): string {
		const parts: string[] = [`Original Question: ${task.query}`, "", "Previous Actions:"];

		for (const step of steps) {
			if (step.type === "tool_use") {
				const input = step.input as { tool: string; args: unknown };
				parts.push(`- Used ${input.tool} with args: ${JSON.stringify(input.args)}`);
				const output = step.output as { data?: unknown; success: boolean };
				if (output.success && output.data) {
					parts.push(`  Result: ${JSON.stringify(output.data).substring(0, 500)}`);
				}
			} else if (step.type === "reason") {
				parts.push(`- Thought: ${step.reasoning}`);
			}
		}

		return parts.join("\n");
	}

	/**
	 * Calculate confidence score
	 */
	private calculateConfidence(steps: AgentStep[], sources: AgentSource[]): number {
		let score = 0.5; // Base score

		// More steps with tool usage = higher confidence
		const toolSteps = steps.filter((s) => s.type === "tool_use").length;
		score += Math.min(toolSteps * 0.1, 0.2);

		// Sources increase confidence
		score += Math.min(sources.length * 0.05, 0.15);

		// No errors = higher confidence
		const hasErrors = steps.some((s) => s.error);
		if (!hasErrors) {
			score += 0.1;
		}

		return Math.min(score, 1.0);
	}

	/**
	 * Update task status
	 */
	private updateTaskStatus(taskId: string, updates: Partial<AgentStatus>): void {
		const current = this.activeTasks.get(taskId);
		if (current) {
			this.activeTasks.set(taskId, { ...current, ...updates });
		}
	}

	/**
	 * Add to memory
	 */
	private addToMemory(entry: AgentMemory): void {
		this.memory.push(entry);

		// Keep only last 100 memories
		if (this.memory.length > 100) {
			this.memory = this.memory.slice(-100);
		}
	}
}

// Singleton instance
let agentInstance: AgentMode | null = null;

/**
 * Get agent mode singleton
 */
export function getAgentMode(config?: AgentConfig): AgentMode {
	if (!agentInstance) {
		agentInstance = new AgentMode(config);
	}
	return agentInstance;
}

/**
 * Reset agent mode singleton
 */
export function resetAgentMode(): void {
	agentInstance = null;
}
