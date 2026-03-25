/**
 * Agent Tool Registry
 *
 * Central registry for all agent tools.
 *
 * @module Alfrederix/Agent
 */

import { getLogger } from "@/utils/logger";
import { analyzeTool } from "./tools/analyze.tool";
import { calculatorTool } from "./tools/calculator.tool";
import { retrievalTool } from "./tools/retrieval.tool";
import type { AgentTool } from "./types";

const logger = getLogger().child({ module: "AgentToolRegistry" });

/**
 * Built-in tools available to all agents
 */
export const BUILT_IN_TOOLS: AgentTool[] = [retrievalTool, calculatorTool, analyzeTool];

/**
 * Tool Registry
 */
export class AgentToolRegistry {
	private tools = new Map<string, AgentTool>();

	constructor() {
		// Register built-in tools
		for (const tool of BUILT_IN_TOOLS) {
			this.register(tool);
		}
	}

	/**
	 * Register a tool
	 */
	register(tool: AgentTool): void {
		this.tools.set(tool.name, tool);
		logger.debug({ toolName: tool.name }, "Tool registered");
	}

	/**
	 * Get tool by name
	 */
	get(name: string): AgentTool | undefined {
		return this.tools.get(name);
	}

	/**
	 * Check if tool exists
	 */
	has(name: string): boolean {
		return this.tools.has(name);
	}

	/**
	 * Get all registered tools
	 */
	getAll(): AgentTool[] {
		return Array.from(this.tools.values());
	}

	/**
	 * Get tools by names
	 */
	getMany(names: string[]): AgentTool[] {
		return names
			.map((name) => this.tools.get(name))
			.filter((tool): tool is AgentTool => tool !== undefined);
	}

	/**
	 * Unregister a tool
	 */
	unregister(name: string): boolean {
		const existed = this.tools.delete(name);
		if (existed) {
			logger.debug({ toolName: name }, "Tool unregistered");
		}
		return existed;
	}

	/**
	 * Get tool schemas for function calling
	 */
	getSchemas(names?: string[]): Array<AgentTool["schema"]> {
		const tools = names ? this.getMany(names) : this.getAll();
		return tools.map((t) => t.schema);
	}

	/**
	 * Clear all tools (except built-in)
	 */
	clear(): void {
		const builtInNames = new Set(BUILT_IN_TOOLS.map((t) => t.name));
		for (const [name] of this.tools) {
			if (!builtInNames.has(name)) {
				this.tools.delete(name);
			}
		}
		logger.debug("Custom tools cleared");
	}
}

// Singleton instance
let registryInstance: AgentToolRegistry | null = null;

/**
 * Get tool registry singleton
 */
export function getAgentToolRegistry(): AgentToolRegistry {
	if (!registryInstance) {
		registryInstance = new AgentToolRegistry();
	}
	return registryInstance;
}

/**
 * Reset tool registry singleton
 */
export function resetAgentToolRegistry(): void {
	registryInstance = null;
}

/**
 * Tool registry singleton instance
 */
export const toolRegistry = getAgentToolRegistry();
