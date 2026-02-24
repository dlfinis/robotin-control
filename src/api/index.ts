#!/usr/bin/env bun
/**
 * API Server Entry Point
 *
 * Usage:
 *   bun run src/api/index.ts
 *   bun run src/api/index.ts --port 3001
 */

import { startServer } from "./server";

const args = process.argv.slice(2);
const portArg = args.find((arg) => arg.startsWith("--port="));
const port = portArg ? Number.parseInt(portArg.split("=")[1]) : 3000;

startServer(port);

// Handle graceful shutdown
process.on("SIGINT", () => {
	console.log("\n👋 Shutting down server...");
	process.exit(0);
});

process.on("SIGTERM", () => {
	console.log("\n👋 Shutting down server...");
	process.exit(0);
});
