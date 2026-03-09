import { describe, expect, it } from "bun:test";
import { DIContainer, SERVICE_TOKENS } from "../../../src/core/container/di-container";

// Interfaces y clases de prueba
interface TestService {
  getValue(): string;
}

class TestServiceImpl implements TestService {
  constructor(private prefix: string = "test") {}
  
  getValue(): string {
    return `${this.prefix}-value`;
  }
}

interface TestDependency {
  getName(): string;
}

class TestDependencyImpl implements TestDependency {
  constructor(private name: string = "dependency") {}
  
  getName(): string {
    return this.name;
  }
}

describe("DIContainer", () => {
  describe("Registration and Resolution", () => {
    it("should register and resolve a service with useClass", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
      expect(service.getValue()).toBe("test-value");
    });
    
    it("should register and resolve a service with useFactory", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      container.register<TestService>({
        token,
        useFactory: () => new TestServiceImpl("factory"),
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
      expect(service.getValue()).toBe("factory-value");
    });
    
    it("should register and resolve a service with useValue", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      const serviceInstance = new TestServiceImpl("value");
      
      container.register<TestService>({
        token,
        useValue: serviceInstance,
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(token);
      
      expect(service).toBe(serviceInstance);
      expect(service.getValue()).toBe("value-value");
    });
    
    it("should handle dependencies correctly", () => {
      const container = new DIContainer();
      const serviceToken = Symbol("TestService");
      const depToken = Symbol("TestDependency");
      
      // Registrar dependencia
      container.register<TestDependency>({
        token: depToken,
        useFactory: () => new TestDependencyImpl("dep"),
        lifecycle: "singleton",
      });
      
      // Registrar servicio que depende de la dependencia
      container.register<TestService>({
        token: serviceToken,
        useFactory: (dep: TestDependency) => new TestServiceImpl(`prefix-${dep.getName()}`),
        deps: [depToken],
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(serviceToken);
      
      expect(service.getValue()).toBe("prefix-dep-value");
    });
    
    it("should handle singleton lifecycle", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service1 = container.resolve<TestService>(token);
      const service2 = container.resolve<TestService>(token);
      
      expect(service1).toBe(service2); // Debe ser la misma instancia
    });
    
    it("should handle transient lifecycle", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "transient",
      });
      
      const service1 = container.resolve<TestService>(token);
      const service2 = container.resolve<TestService>(token);
      
      expect(service1).not.toBe(service2); // Debe ser instancias diferentes
      expect(service1.getValue()).toBe(service2.getValue()); // Pero mismo valor
    });
  });
  
  describe("Parent Container", () => {
    it("should resolve services from parent container", () => {
      const parent = new DIContainer();
      const child = new DIContainer(parent);
      const token = Symbol("TestService");
      
      parent.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service = child.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
      expect(service.getValue()).toBe("test-value");
    });
    
    it("should prefer local service over parent service", () => {
      const parent = new DIContainer();
      const child = new DIContainer(parent);
      const token = Symbol("TestService");
      
      parent.register<TestService>({
        token,
        useFactory: () => new TestServiceImpl("parent"),
        lifecycle: "singleton",
      });
      
      child.register<TestService>({
        token,
        useFactory: () => new TestServiceImpl("child"),
        lifecycle: "singleton",
      });
      
      const service = child.resolve<TestService>(token);
      
      expect(service.getValue()).toBe("child-value");
    });
  });
  
  describe("Service Registration Management", () => {
    it("should check if service is registered", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      expect(container.isRegistered(token)).toBe(false);
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
      });
      
      expect(container.isRegistered(token)).toBe(true);
    });
    
    it("should get service registration", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      const registration: any = {
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      };
      
      container.register<TestService>(registration);
      
      const retrievedRegistration = container.getRegistration(token);
      
      expect(retrievedRegistration).toBeDefined();
      expect(retrievedRegistration?.token).toBe(token);
    });
    
    it("should reset singleton instances", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service1 = container.resolve<TestService>(token);
      container.reset();
      const service2 = container.resolve<TestService>(token);
      
      expect(service1).not.toBe(service2); // Debe ser nuevas instancias después del reset
    });
  });
  
  describe("Scope Creation", () => {
    it("should create child scope", () => {
      const container = new DIContainer();
      const scope = container.createScope();
      
      expect(scope).toBeInstanceOf(DIContainer);
      expect(scope).not.toBe(container);
    });
    
    it("should maintain parent-child relationship in scope", () => {
      const container = new DIContainer();
      const token = Symbol("TestService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
      });
      
      const scope = container.createScope();
      const service = scope.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
    });
  });
  
  describe("Standard Service Tokens", () => {
    it("should have all standard service tokens defined", () => {
      expect(SERVICE_TOKENS.LLM_PROVIDER).toBeDefined();
      expect(SERVICE_TOKENS.LLM_SERVICE).toBeDefined();
      expect(SERVICE_TOKENS.VECTOR_STORE).toBeDefined();
      expect(SERVICE_TOKENS.KNOWLEDGE_REPOSITORY).toBeDefined();
      expect(SERVICE_TOKENS.CHUNK_REPOSITORY).toBeDefined();
      expect(SERVICE_TOKENS.PARSER_REGISTRY).toBeDefined();
      expect(SERVICE_TOKENS.RETRIEVAL_SERVICE).toBeDefined();
      expect(SERVICE_TOKENS.KNOWLEDGE_SERVICE).toBeDefined();
      expect(SERVICE_TOKENS.QUERY_PIPELINE_BUILDER).toBeDefined();
    });
    
    it("should be able to use standard tokens", () => {
      const container = new DIContainer();
      
      // Aunque no tengamos implementaciones reales aún, podemos verificar que los tokens se pueden usar
      expect(() => {
        container.isRegistered(SERVICE_TOKENS.LLM_PROVIDER);
      }).not.toThrow();
    });
  });
  
  describe("Error Handling", () => {
    it("should throw error when resolving unregistered service", () => {
      const container = new DIContainer();
      const token = Symbol("UnregisteredService");
      
      expect(() => {
        container.resolve<TestService>(token);
      }).toThrow("Service not registered");
    });
    
    it("should handle invalid registration", () => {
      const container = new DIContainer();
      const token = Symbol("InvalidService");
      
      // Registrar sin ninguna estrategia
      container.register<any>({
        token,
        lifecycle: "singleton",
      } as any);
      
      expect(() => {
        container.resolve<any>(token);
      }).toThrow("Invalid registration for token");
    });
  });
});