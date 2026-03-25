/**
 * Analysis Tool for Agent
 *
 * Performs deep analysis of content with reasoning.
 *
 * @module Alfrederix/Agent
 */

import { getAIService } from "@/core/ai";
import type { AgentTool, ToolContext, ToolResult } from "../types";

/**
 * Analysis tool for deep content analysis
 */
export const analyzeTool: AgentTool = {
	name: "analyze",
	description:
		"Perform deep analysis of text content with structured reasoning. Use this for complex analysis, identifying patterns, relationships, or deep insights.",
	schema: {
		name: "analyze",
		description: "Perform deep analysis of content",
		parameters: {
			type: "object",
			properties: {
				content: {
					type: "string",
					description: "The content to analyze",
				},
				analysisType: {
					type: "string",
					enum: [
						"structure",
						"relationships",
						"patterns",
						"sentiment",
						"key_points",
						"comprehensive",
					],
					description: "Type of analysis to perform",
				},
				focusAreas: {
					type: "array",
					items: { type: "string" },
					description: "Specific areas to focus the analysis on",
				},
			},
			required: ["content", "analysisType"],
		},
	},

	async execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
		const content = args.content as string;
		const analysisType = args.analysisType as string;
		const focusAreas = args.focusAreas as string[] | undefined;

		try {
			const aiService = getAIService();

			const prompt = buildAnalysisPrompt(content, analysisType, focusAreas);

			const response = await aiService.generate(prompt, {
				temperature: 0.3,
				maxTokens: 2048,
			});

			const analysis = parseAnalysisResponse(response.content);

			return {
				success: true,
				data: {
					analysisType,
					content: analysis,
					rawResponse: response.content,
					focusAreas,
					query: context.query,
				},
				metadata: {
					model: response.model,
					tokensUsed: response.usage?.totalTokens,
				},
			};
		} catch (error) {
			return {
				success: false,
				error: `Analysis failed: ${error instanceof Error ? error.message : "Unknown error"}`,
			};
		}
	},
};

/**
 * Build analysis prompt
 */
function buildAnalysisPrompt(content: string, analysisType: string, focusAreas?: string[]): string {
	const focusText = focusAreas ? `\nFocus on these specific areas: ${focusAreas.join(", ")}` : "";

	const typeInstructions: Record<string, string> = {
		structure:
			"Analyze the structure and organization of this content. Identify main sections, hierarchy, and how ideas are organized.",
		relationships:
			"Analyze the relationships between concepts, entities, and ideas in this content. Identify connections, dependencies, and interactions.",
		patterns:
			"Identify patterns, trends, and recurring themes in this content. Look for similarities, differences, and sequences.",
		sentiment:
			"Analyze the sentiment, tone, and emotional content. Identify positive, negative, or neutral elements and the overall attitude.",
		key_points:
			"Extract the key points, main arguments, and critical information. Focus on what's most important.",
		comprehensive:
			"Perform a comprehensive analysis covering structure, relationships, patterns, and key insights.",
	};

	return `
${typeInstructions[analysisType] || typeInstructions.comprehensive}${focusText}

CONTENT TO ANALYZE:
---
${content.substring(0, 8000)}
---

Provide your analysis in this structured format:

SUMMARY:
[Brief summary of the analysis]

KEY FINDINGS:
- [Finding 1]
- [Finding 2]
- [Finding 3]

DETAILED ANALYSIS:
[Your detailed analysis here]

INSIGHTS:
- [Insight 1]
- [Insight 2]

RECOMMENDATIONS (if applicable):
- [Recommendation 1]
- [Recommendation 2]
  `.trim();
}

/**
 * Parse analysis response
 */
function parseAnalysisResponse(content: string): {
	summary: string;
	findings: string[];
	detailed: string;
	insights: string[];
	recommendations: string[];
} {
	const sections = {
		summary: "",
		findings: [] as string[],
		detailed: "",
		insights: [] as string[],
		recommendations: [] as string[],
	};

	const lines = content.split("\n");
	let currentSection: keyof typeof sections | null = null;

	for (const line of lines) {
		const trimmed = line.trim();

		if (trimmed.startsWith("SUMMARY:")) {
			currentSection = "summary";
			sections.summary = trimmed.replace("SUMMARY:", "").trim();
		} else if (trimmed.startsWith("KEY FINDINGS:")) {
			currentSection = "findings";
		} else if (trimmed.startsWith("DETAILED ANALYSIS:")) {
			currentSection = "detailed";
		} else if (trimmed.startsWith("INSIGHTS:")) {
			currentSection = "insights";
		} else if (trimmed.startsWith("RECOMMENDATIONS:")) {
			currentSection = "recommendations";
		} else if (trimmed.startsWith("-") && currentSection) {
			const item = trimmed.substring(1).trim();
			if (currentSection === "findings") sections.findings.push(item);
			else if (currentSection === "insights") sections.insights.push(item);
			else if (currentSection === "recommendations") sections.recommendations.push(item);
		} else if (trimmed && currentSection === "summary") {
			sections.summary += ` ${trimmed}`;
		} else if (trimmed && currentSection === "detailed") {
			sections.detailed += (sections.detailed ? "\n" : "") + trimmed;
		}
	}

	return sections;
}
