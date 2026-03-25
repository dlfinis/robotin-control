/**
 * Calculator Tool for Agent
 *
 * Performs mathematical calculations safely.
 *
 * @module Alfrederix/Agent
 */

import type { AgentTool, ToolContext, ToolResult } from "../types";

/**
 * Calculator tool for mathematical operations
 */
export const calculatorTool: AgentTool = {
	name: "calculate",
	description:
		"Perform mathematical calculations. Use this for any math operations, statistics, or numerical analysis.",
	schema: {
		name: "calculate",
		description: "Perform mathematical calculations",
		parameters: {
			type: "object",
			properties: {
				expression: {
					type: "string",
					description:
						"The mathematical expression to evaluate (e.g., '2 + 2', 'sqrt(16)', 'sum([1,2,3,4,5])')",
				},
				operation: {
					type: "string",
					enum: ["evaluate", "sum", "average", "median", "max", "min", "stdDev"],
					description: "The type of calculation to perform",
				},
				values: {
					type: "array",
					items: { type: "number" },
					description: "Array of numbers for statistical operations",
				},
			},
			required: ["expression"],
		},
	},

	async execute(args: Record<string, unknown>, _context: ToolContext): Promise<ToolResult> {
		const expression = args.expression as string;
		const operation = (args.operation as string) || "evaluate";
		const values = args.values as number[] | undefined;

		try {
			let result: number;

			switch (operation) {
				case "sum":
					if (!values || values.length === 0) {
						throw new Error("Values array required for sum operation");
					}
					result = values.reduce((a, b) => a + b, 0);
					break;

				case "average":
					if (!values || values.length === 0) {
						throw new Error("Values array required for average operation");
					}
					result = values.reduce((a, b) => a + b, 0) / values.length;
					break;

				case "median": {
					if (!values || values.length === 0) {
						throw new Error("Values array required for median operation");
					}
					const sorted = [...values].sort((a, b) => a - b);
					const mid = Math.floor(sorted.length / 2);
					result = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
					break;
				}

				case "max":
					if (!values || values.length === 0) {
						throw new Error("Values array required for max operation");
					}
					result = Math.max(...values);
					break;

				case "min":
					if (!values || values.length === 0) {
						throw new Error("Values array required for min operation");
					}
					result = Math.min(...values);
					break;

				case "stdDev": {
					if (!values || values.length === 0) {
						throw new Error("Values array required for stdDev operation");
					}
					const mean = values.reduce((a, b) => a + b, 0) / values.length;
					const squaredDiffs = values.map((v) => (v - mean) ** 2);
					result = Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / values.length);
					break;
				}

				default:
					// Safe evaluation of mathematical expressions
					result = evaluateExpression(expression);
			}

			return {
				success: true,
				data: {
					expression,
					operation,
					result,
					formatted: formatNumber(result),
				},
			};
		} catch (error) {
			return {
				success: false,
				error: `Calculation failed: ${error instanceof Error ? error.message : "Unknown error"}`,
			};
		}
	},
};

/**
 * Safely evaluate a mathematical expression
 */
function evaluateExpression(expr: string): number {
	// Remove any potentially dangerous characters
	const sanitized = expr
		.replace(/[^\d\+\-\*\/\.\(\)\s\^sqrtabsroundceilfloor]/gi, "")
		.replace(/\^/g, "**")
		.replace(/sqrt/gi, "Math.sqrt")
		.replace(/abs/gi, "Math.abs")
		.replace(/round/gi, "Math.round")
		.replace(/ceil/gi, "Math.ceil")
		.replace(/floor/gi, "Math.floor");

	// Use Function constructor for safer evaluation than eval()
	try {
		const fn = new Function(`return ${sanitized}`);
		const result = fn();

		if (typeof result !== "number" || !Number.isFinite(result)) {
			throw new Error("Invalid result");
		}

		return result;
	} catch {
		throw new Error(`Invalid expression: ${expr}`);
	}
}

/**
 * Format number for display
 */
function formatNumber(num: number): string {
	if (Number.isInteger(num)) {
		return num.toString();
	}
	return num.toFixed(4).replace(/\.?0+$/, "");
}
