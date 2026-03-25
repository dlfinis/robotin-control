import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger as honoLogger } from "hono/logger";
import { prettyJSON } from "hono/pretty-json";
import agentRouter from "./routes/agent";
import { documentsRouter } from "./routes/documents";
import feedbackRouter from "./routes/feedback";
import finetuneRouter from "./routes/finetune";
import ingestionRouter from "./routes/ingestion";
import knowledgeRouter from "./routes/knowledge";
import { logsRouter } from "./routes/logs";
import multimodalRouter from "./routes/multimodal";
import { projectsRouter } from "./routes/projects";
import promptsRouter from "./routes/prompts";
import { queryRouter } from "./routes/query";
import { reasoningRouter } from "./routes/reasoning";
import retrievalRouter from "./routes/retrieval";
import { statsRouter } from "./routes/stats";

const app = new Hono();

// Middleware
app.use(
	cors({
		origin: ["http://localhost:5173", "http://localhost:4173"],
		allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
		allowHeaders: ["Content-Type", "Authorization"],
		credentials: true,
	}),
);

app.use(honoLogger());
app.use(prettyJSON());

// Health check
app.get("/health", (c) => c.json({ status: "ok", timestamp: new Date().toISOString() }));

// API Routes
app.route("/api/projects", projectsRouter);
app.route("/api/documents", documentsRouter);
app.route("/api/ingest", ingestionRouter);
app.route("/api/retrieve", retrievalRouter);
app.route("/api/query", queryRouter);
app.route("/api/reasoning", reasoningRouter);
app.route("/api/agent", agentRouter);
app.route("/api/multimodal", multimodalRouter);
app.route("/api/feedback", feedbackRouter);
app.route("/api/finetune", finetuneRouter);
app.route("/api/prompts", promptsRouter);
app.route("/api/logs", logsRouter);
app.route("/api/stats", statsRouter);
app.route("/api/knowledge", knowledgeRouter);

// Error handling
app.onError((err, c) => {
	console.error("API Error:", err);
	return c.json(
		{
			error: "Internal Server Error",
			message: err.message,
		},
		500,
	);
});

// 404 handler
app.notFound((c) => c.json({ error: "Not Found" }, 404));

export function startServer(port = 3000) {
	console.log(`🚀 Server starting on http://localhost:${port}`);

	serve({
		fetch: app.fetch,
		port,
	});

	return app;
}

export { app };
