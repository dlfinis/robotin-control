/**
 * Streaming Response Handler
 *
 * Handles streaming responses from AI models using SSE (Server-Sent Events).
 *
 * @module Alfrederix/AI
 */

import type { AIStreamChunk } from "./types";

/**
 * SSE message format
 */
export interface SSEMessage {
	/** Event type */
	event?: string;
	/** Message data */
	data: string;
	/** Optional ID */
	id?: string;
	/** Retry interval */
	retry?: number;
}

/**
 * Streaming Handler
 *
 * Manages streaming responses and converts to SSE format.
 */
export class StreamingHandler {
	private encoder = new TextEncoder();

	/**
	 * Create SSE stream from async iterable
	 */
	createSSEStream(chunks: AsyncIterable<AIStreamChunk>): ReadableStream {
		const encoder = this.encoder;

		return new ReadableStream({
			async start(controller) {
				try {
					for await (const chunk of chunks) {
						const sseMessage = StreamingHandler.formatSSE({
							event: chunk.type,
							data: JSON.stringify(chunk),
						});

						controller.enqueue(encoder.encode(sseMessage));
					}

					// Send final done message
					controller.enqueue(
						encoder.encode(StreamingHandler.formatSSE({ event: "done", data: "" })),
					);

					controller.close();
				} catch (error) {
					// Send error message
					const errorMessage = StreamingHandler.formatSSE({
						event: "error",
						data: JSON.stringify({
							error: error instanceof Error ? error.message : "Stream error",
						}),
					});
					controller.enqueue(encoder.encode(errorMessage));
					controller.close();
				}
			},
		});
	}

	/**
	 * Create text stream (for simple text streaming)
	 */
	createTextStream(textStream: AsyncIterable<string>): ReadableStream {
		const encoder = this.encoder;

		return new ReadableStream({
			async start(controller) {
				try {
					for await (const text of textStream) {
						const message = StreamingHandler.formatSSE({
							event: "content",
							data: JSON.stringify({ type: "content", delta: text }),
						});
						controller.enqueue(encoder.encode(message));
					}

					controller.enqueue(
						encoder.encode(StreamingHandler.formatSSE({ event: "done", data: "" })),
					);
					controller.close();
				} catch (error) {
					controller.error(error);
				}
			},
		});
	}

	/**
	 * Format message as SSE
	 */
	static formatSSE(message: SSEMessage): string {
		const lines: string[] = [];

		if (message.event) {
			lines.push(`event: ${message.event}`);
		}

		if (message.id) {
			lines.push(`id: ${message.id}`);
		}

		if (message.retry !== undefined) {
			lines.push(`retry: ${message.retry}`);
		}

		// Data can be multi-line
		const dataLines = message.data.split("\n");
		for (const line of dataLines) {
			lines.push(`data: ${line}`);
		}

		lines.push(""); // Empty line to end message
		lines.push("");

		return lines.join("\n");
	}

	/**
	 * Parse SSE message from string
	 */
	static parseSSE(data: string): SSEMessage | null {
		const lines = data.split("\n");
		const message: Partial<SSEMessage> = {};

		for (const line of lines) {
			if (line.startsWith("event:")) {
				message.event = line.slice(6).trim();
			} else if (line.startsWith("data:")) {
				const dataLine = line.slice(5).trim();
				message.data = message.data ? `${message.data}\n${dataLine}` : dataLine;
			} else if (line.startsWith("id:")) {
				message.id = line.slice(3).trim();
			} else if (line.startsWith("retry:")) {
				message.retry = Number.parseInt(line.slice(6).trim(), 10);
			}
		}

		if (!message.data) {
			return null;
		}

		return message as SSEMessage;
	}

	/**
	 * Create SSE headers for HTTP response
	 */
	static getSSEHeaders(): Record<string, string> {
		return {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache",
			Connection: "keep-alive",
		};
	}
}

// Singleton instance
let handlerInstance: StreamingHandler | null = null;

/**
 * Get streaming handler singleton
 */
export function getStreamingHandler(): StreamingHandler {
	if (!handlerInstance) {
		handlerInstance = new StreamingHandler();
	}
	return handlerInstance;
}

/**
 * Reset streaming handler singleton
 */
export function resetStreamingHandler(): void {
	handlerInstance = null;
}
