/**
 * Test Configuration
 * 
 * Centralized configuration for different test suites.
 * Controls which tests run and how they behave.
 */

export interface TestConfig {
  /** Skip tests that require real LLM */
  skipLLMTests: boolean;
  /** Use mock LLM instead of real one */
  useMockLLM: boolean;
  /** Use test database (in-memory) */
  useTestDatabase: boolean;
  /** Default timeout for tests */
  timeout: number;
  /** Run in verbose mode */
  verbose: boolean;
}

export const TEST_CONFIG = {
  /** Quick tests - default for development */
  quick: {
    skipLLMTests: true,
    useMockLLM: true,
    useTestDatabase: true,
    timeout: 5000,
    verbose: false,
  } as TestConfig,
  
  /** Integration tests - CI pipeline */
  integration: {
    skipLLMTests: true,
    useMockLLM: true,
    useTestDatabase: true,
    timeout: 30000,
    verbose: true,
  } as TestConfig,
  
  /** Validation tests - manual execution only */
  validation: {
    skipLLMTests: false,
    useMockLLM: false,
    useTestDatabase: true,
    timeout: 120000,
    verbose: true,
  } as TestConfig,
} as const;

/**
 * Check if validation suite should run
 * Set INCLUDE_VALIDATION=true to enable
 */
export function isValidationSuiteEnabled(): boolean {
  return process.env.INCLUDE_VALIDATION === "true";
}

/**
 * Check if integration suite should run
 * Set INCLUDE_INTEGRATION=true to enable
 */
export function isIntegrationSuiteEnabled(): boolean {
  return process.env.INCLUDE_INTEGRATION === "true" || isValidationSuiteEnabled();
}

/**
 * Get current test configuration based on environment
 */
export function getTestConfig(): TestConfig {
  if (isValidationSuiteEnabled()) {
    return TEST_CONFIG.validation;
  }
  if (isIntegrationSuiteEnabled()) {
    return TEST_CONFIG.integration;
  }
  return TEST_CONFIG.quick;
}

/**
 * Skip condition for validation tests
 * Use with describe.skipIf() or it.skipIf()
 */
export function skipValidation(): boolean {
  return !isValidationSuiteEnabled();
}

/**
 * Skip condition for integration tests
 * Use with describe.skipIf() or it.skipIf()
 */
export function skipIntegration(): boolean {
  return !isIntegrationSuiteEnabled();
}
