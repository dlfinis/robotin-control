/**
 * Agent Mode Module
 *
 * Intelligent task execution with tool use and reasoning.
 *
 * @example
 * ```typescript
 * import { getAgentMode, AgentTask } from "@/core/agent";
 *
 * const agent = getAgentMode();
 *
 * const task: AgentTask = {
 *   id: "task-1",
 *   type: "research",
 *   query: "What are the key features of this system?",
 *   projectId: "proj-1",
 * };
 *
 * const result = await agent.execute(task);
 * console.log(result.answer);
 * ```
 *
 * @module Alfrederix/Agent
 */

// Types
export type {
	AgentTask,
	AgentTaskType,
	AgentContext,
	AgentStep,
	AgentStepType,
	AgentResult,
	AgentSource,
	AgentTool,
	ToolContext,
	ToolResult,
	AgentConfig,
	AgentStatus,
	AgentStreamChunk,
	AgentMemory,
} from "./types";

// Tool Registry
export {
	AgentToolRegistry,
	getAgentToolRegistry,
	resetAgentToolRegistry,
	BUILT_IN_TOOLS,
} from "./tool-registry";

// Tools
export { retrievalTool } from "./tools/retrieval.tool";
export { calculatorTool } from "./tools/calculator.tool";
export { analyzeTool } from "./tools/analyze.tool";

// Agent Mode
export { AgentMode, getAgentMode, resetAgentMode } from "./agent-mode";
