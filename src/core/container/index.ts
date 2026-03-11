/**
 * Dependency Injection Container Module
 *
 * Centralizes exports for the DI container system.
 * This module provides the infrastructure for dependency injection
 * following SOLID principles.
 */

// Main container classes
export {
	DIContainer,
	type ServiceToken,
	type ServiceRegistration,
	type Lifecycle,
	SERVICE_TOKENS,
} from "./di-container";
export { ApplicationContainer } from "./application-container";

// Re-export types
export type { IServiceContainer, ServiceTokens } from "./di-container";
