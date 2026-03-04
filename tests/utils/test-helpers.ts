/**
 * Test Helpers
 * 
 * Common utilities for tests.
 */

import { config } from "dotenv";

// Load test environment
config({ path: ".env.test" });

import { expect } from "bun:test";

/**
 * Wait for a condition to be true
 */
export async function waitFor(
  condition: () => boolean,
  timeout: number = 5000,
  interval: number = 100
): Promise<void> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeout) {
    if (condition()) {
      return;
    }
    await new Promise(resolve => setTimeout(resolve, interval));
  }
  
  throw new Error(`Timeout waiting for condition after ${timeout}ms`);
}

/**
 * Create a test project
 */
export async function createTestProject(name?: string): Promise<{ id: string; name: string }> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  const response = await fetch(`${API_BASE}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: name || `Test Project ${Date.now()}`,
      description: "Created by test suite",
    }),
  });
  
  if (!response.ok) {
    throw new Error(`Failed to create project: ${response.statusText}`);
  }
  
  return response.json();
}

/**
 * Delete a test project
 */
export async function deleteTestProject(projectId: string): Promise<void> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  const response = await fetch(`${API_BASE}/api/projects/${projectId}`, {
    method: "DELETE",
  });
  
  if (!response.ok) {
    console.warn(`Failed to delete project ${projectId}: ${response.statusText}`);
  }
}

/**
 * Upload a test document
 */
export async function uploadTestDocument(
  projectId: string,
  filename: string,
  content: string
): Promise<{ id: string; name: string }> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  const blob = new Blob([content], { type: "text/plain" });
  const formData = new FormData();
  formData.append("file", blob, filename);
  
  const response = await fetch(`${API_BASE}/api/projects/${projectId}/documents`, {
    method: "POST",
    body: formData,
  });
  
  if (!response.ok) {
    throw new Error(`Failed to upload document: ${response.statusText}`);
  }
  
  return response.json();
}

/**
 * Wait for document to be indexed
 */
export async function waitForIndexing(
  documentId: string,
  timeout: number = 30000
): Promise<void> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  await waitFor(async () => {
    const response = await fetch(`${API_BASE}/api/documents/${documentId}`);
    if (!response.ok) return false;
    
    const doc = await response.json();
    return doc.indexed === true;
  }, timeout);
}

/**
 * Clean up all test data
 */
export async function cleanupTestData(): Promise<void> {
  const API_BASE = process.env.TEST_API_URL || "http://localhost:3456";
  
  // Get all projects
  const response = await fetch(`${API_BASE}/api/projects`);
  if (!response.ok) return;
  
  const projects = await response.json();
  
  // Delete projects created by tests
  for (const project of projects) {
    if (project.name?.includes("Test Project")) {
      await deleteTestProject(project.id);
    }
  }
}

/**
 * Assert that two dates are close
 */
export function expectDatesClose(
  actual: Date | string,
  expected: Date | string,
  toleranceMs: number = 1000
): void {
  const actualDate = actual instanceof Date ? actual : new Date(actual);
  const expectedDate = expected instanceof Date ? expected : new Date(expected);
  
  const diff = Math.abs(actualDate.getTime() - expectedDate.getTime());
  expect(diff).toBeLessThan(toleranceMs);
}

/**
 * Generate random test content
 */
export function generateTestContent(paragraphs: number = 3): string {
  const lorem = [
    "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
    "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
    "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.",
    "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.",
  ];
  
  return Array(paragraphs)
    .fill(null)
    .map(() => lorem[Math.floor(Math.random() * lorem.length)])
    .join("\n\n");
}

/**
 * Measure execution time
 */
export async function measureTime<T>(
  fn: () => Promise<T>
): Promise<{ result: T; duration: number }> {
  const start = Date.now();
  const result = await fn();
  const duration = Date.now() - start;
  
  return { result, duration };
}

/**
 * Retry a function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  delayMs: number = 1000
): Promise<T> {
  let lastError: Error;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, delayMs * attempt));
      }
    }
  }
  
  throw lastError!;
}
