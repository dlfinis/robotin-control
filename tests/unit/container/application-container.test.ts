import { describe, expect, it } from "bun:test";
import {
  ApplicationContainer,
  type IApplicationContainer,
  type ServiceRegistration,
} from "../../../src/core/container/application-container";

// Interfaces de prueba
interface TestService {
  getValue(): string;
  setValue(value: string): void;
}

class TestServiceImpl implements TestService {
  private value: string;
  
  constructor(value: string = "default") {
    this.value = value;
  }
  
  getValue(): string {
    return this.value;
  }
  
  setValue(value: string): void {
    this.value = value;
  }
}

interface TestDependency {
  getName(): string;
}

class TestDependencyImpl implements TestDependency {
  private name: string;
  
  constructor(name: string = "dependency") {
    this.name = name;
  }
  
  getName(): string {
    return this.name;
  }
}

describe("ApplicationContainer", () => {
  describe("Service Registration and Resolution", () => {
    it("should register and resolve a service with useClass", () => {
      const container = new ApplicationContainer();
      const token = Symbol("TestService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
      expect(service.getValue()).toBe("default");
    });
    
    it("should register and resolve a service with useFactory", () => {
      const container = new ApplicationContainer();
      const token = Symbol("TestServiceFactory");
      
      container.register<TestService>({
        token,
        useFactory: () => new TestServiceImpl("factory-created"),
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
      expect(service.getValue()).toBe("factory-created");
    });
    
    it("should register and resolve a service with useValue", () => {
      const container = new ApplicationContainer();
      const token = Symbol("TestServiceValue");
      const serviceInstance = new TestServiceImpl("value-instance");
      
      container.register<TestService>({
        token,
        useValue: serviceInstance,
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(token);
      
      expect(service).toBe(serviceInstance);
      expect(service.getValue()).toBe("value-instance");
    });
    
    it("should handle dependencies correctly", () => {
      const container = new ApplicationContainer();
      const serviceToken = Symbol("TestService");
      const depToken = Symbol("TestDependency");
      
      // Registrar dependencia
      container.register<TestDependency>({
        token: depToken,
        useClass: TestDependencyImpl,
        lifecycle: "singleton",
      });
      
      // Registrar servicio que depende de la dependencia
      container.register<TestService>({
        token: serviceToken,
        useFactory: (dep: TestDependency) => {
          return new TestServiceImpl(`prefixed-${dep.getName()}`);
        },
        deps: [depToken],
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(serviceToken);
      
      expect(service.getValue()).toBe("prefixed-dependency");
    });
    
    it("should handle singleton lifecycle correctly", () => {
      const container = new ApplicationContainer();
      const token = Symbol("TestServiceSingleton");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service1 = container.resolve<TestService>(token);
      const service2 = container.resolve<TestService>(token);
      
      expect(service1).toBe(service2); // Debe ser la misma instancia
      service1.setValue("changed");
      expect(service2.getValue()).toBe("changed"); // Cambio reflejado en ambas
    });
    
    it("should handle transient lifecycle correctly", () => {
      const container = new ApplicationContainer();
      const token = Symbol("TestServiceTransient");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "transient",
      });
      
      const service1 = container.resolve<TestService>(token);
      const service2 = container.resolve<TestService>(token);
      
      expect(service1).not.toBe(service2); // Debe ser instancias diferentes
      expect(service1.getValue()).toBe(service2.getValue()); // Pero mismo valor inicial
    });
  });
  
  describe("Container Hierarchy", () => {
    it("should resolve services from parent container", () => {
      const parent = new ApplicationContainer();
      const child = new ApplicationContainer(parent);
      const token = Symbol("ParentService");
      
      parent.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service = child.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
      expect(service.getValue()).toBe("default");
    });
    
    it("should prefer local service over parent service", () => {
      const parent = new ApplicationContainer();
      const child = new ApplicationContainer(parent);
      const token = Symbol("LocalService");
      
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
      
      expect(service.getValue()).toBe("child"); // Debe usar la local
    });
  });
  
  describe("Service Management", () => {
    it("should check if service is registered", () => {
      const container = new ApplicationContainer();
      const token = Symbol("CheckService");
      
      expect(container.isRegistered(token)).toBe(false);
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
      });
      
      expect(container.isRegistered(token)).toBe(true);
    });
    
    it("should get service registration", () => {
      const container = new ApplicationContainer();
      const token = Symbol("GetRegistrationService");
      
      const registration: ServiceRegistration<TestService> = {
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      };
      
      container.register<TestService>(registration);
      
      const retrievedRegistration = container.getRegistration(token);
      
      expect(retrievedRegistration).toBeDefined();
      expect(retrievedRegistration?.token).toBe(token);
      expect(retrievedRegistration?.useClass).toBe(TestServiceImpl);
    });
    
    it("should reset singleton instances", () => {
      const container = new ApplicationContainer();
      const token = Symbol("ResetService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
        lifecycle: "singleton",
      });
      
      const service1 = container.resolve<TestService>(token);
      service1.setValue("first-instance");
      
      container.reset();
      
      const service2 = container.resolve<TestService>(token);
      
      expect(service1).not.toBe(service2); // Nueva instancia después del reset
      expect(service2.getValue()).toBe("default"); // Valor por defecto restaurado
    });
  });
  
  describe("Container Scope", () => {
    it("should create child scope", () => {
      const container = new ApplicationContainer();
      const scope = container.createScope();
      
      expect(scope).toBeInstanceOf(ApplicationContainer);
      expect(scope).not.toBe(container);
    });
    
    it("should maintain parent-child relationship in scope", () => {
      const container = new ApplicationContainer();
      const token = Symbol("ScopeService");
      
      container.register<TestService>({
        token,
        useClass: TestServiceImpl,
      });
      
      const scope = container.createScope();
      const service = scope.resolve<TestService>(token);
      
      expect(service).toBeInstanceOf(TestServiceImpl);
    });
  });
  
  describe("Error Handling", () => {
    it("should throw error when resolving unregistered service", () => {
      const container = new ApplicationContainer();
      const token = Symbol("UnregisteredService");
      
      expect(() => {
        container.resolve<TestService>(token);
      }).toThrow("Service not registered");
    });
    
    it("should handle invalid registration", () => {
      const container = new ApplicationContainer();
      const token = Symbol("InvalidService");
      
      // Registrar sin estrategia de creación
      container.register<any>({
        token,
        lifecycle: "singleton",
      } as any);
      
      expect(() => {
        container.resolve<any>(token);
      }).toThrow("Invalid registration for token");
    });
  });
  
  describe("Complex Dependency Chains", () => {
    it("should handle multi-level dependencies", () => {
      const container = new ApplicationContainer();
      
      const depAToken = Symbol("DependencyA");
      const depBToken = Symbol("DependencyB");
      const serviceToken = Symbol("ComplexService");
      
      // Registrar dependencia A
      container.register<TestDependency>({
        token: depAToken,
        useFactory: () => new TestDependencyImpl("depA"),
        lifecycle: "singleton",
      });
      
      // Registrar dependencia B que depende de A
      container.register<TestService>({
        token: depBToken,
        useFactory: (depA: TestDependency) => new TestServiceImpl(`derived-from-${depA.getName()}`),
        deps: [depAToken],
        lifecycle: "singleton",
      });
      
      // Registrar servicio que depende de B
      container.register<TestService>({
        token: serviceToken,
        useFactory: (depB: TestService) => {
          const baseValue = depB.getValue();
          return new TestServiceImpl(`final-${baseValue}`);
        },
        deps: [depBToken],
        lifecycle: "singleton",
      });
      
      const service = container.resolve<TestService>(serviceToken);
      
      expect(service.getValue()).toBe("final-derived-from-depA");
    });
  });
});