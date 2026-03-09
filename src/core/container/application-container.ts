/**
 * Contenedor de Aplicación con Inyección de Dependencias
 * Basado en principios SOLID - DIP (Dependency Inversion Principle)
 *
 * Contenedor principal que gestiona todas las dependencias de la aplicación
 */

import type {
	IChunkRepository,
	IKnowledgeRepository,
	IKnowledgeService,
	ILLMProvider,
	ILLMService,
	IParser,
	IParserRegistry,
	IQueryHandler,
	IRetrievalService,
	IVectorStore,
	ServiceTokens,
} from "../contracts";

export type ServiceToken<T> = string | symbol;

export interface ServiceRegistration<T> {
	token: ServiceToken<T>;
	useClass?: new (...args: any[]) => T;
	useFactory?: (...deps: any[]) => T;
	useValue?: T;
	deps?: ServiceToken<any>[];
	lifecycle?: "singleton" | "transient" | "scoped";
}

export interface IApplicationContainer {
	/**
	 * Registra un servicio
	 */
	register<T>(registration: ServiceRegistration<T>): void;

	/**
	 * Resuelve una instancia de servicio
	 */
	resolve<T>(token: ServiceToken<T>): T;

	/**
	 * Verifica si un servicio está registrado
	 */
	isRegistered<T>(token: ServiceToken<T>): boolean;

	/**
	 * Obtiene el registro de un servicio
	 */
	getRegistration<T>(token: ServiceToken<T>): ServiceRegistration<T> | undefined;

	/**
	 * Limpia instancias singleton
	 */
	reset(): void;

	/**
	 * Crea un scope hijo (para scoped dependencies)
	 */
	createScope(): IApplicationContainer;
}

export class ApplicationContainer implements IApplicationContainer {
	private readonly registrations = new Map<ServiceToken<any>, ServiceRegistration<any>>();
	private readonly instances = new Map<ServiceToken<any>, any>();
	private readonly parent?: ApplicationContainer;

	constructor(parent?: ApplicationContainer) {
		this.parent = parent;
	}

	/**
	 * Registra un servicio en el contenedor
	 */
	register<T>(registration: ServiceRegistration<T>): void {
		this.registrations.set(registration.token, {
			...registration,
			lifecycle: registration.lifecycle || "singleton",
		});
	}

	/**
	 * Resuelve una instancia de servicio
	 */
	resolve<T>(token: ServiceToken<T>): T {
		// Verificar si ya existe instancia singleton
		if (this.lifecycle !== "transient" && this.instances.has(token)) {
			return this.instances.get(token) as T;
		}

		const registration = this.registrations.get(token);

		if (!registration) {
			if (this.parent) {
				return this.parent.resolve(token);
			}
			throw new Error(`Service not registered: ${String(token)}`);
		}

		let instance: T;

		if (registration.useValue !== undefined) {
			// Caso: uso de valor
			instance = registration.useValue;
		} else if (registration.useFactory) {
			// Caso: uso de factory
			const dependencies = registration.deps?.map((dep) => this.resolve(dep)) || [];
			instance = registration.useFactory(...dependencies);
		} else if (registration.useClass) {
			// Caso: uso de clase
			const dependencies = registration.deps?.map((dep) => this.resolve(dep)) || [];
			instance = new registration.useClass(...dependencies);
		} else {
			throw new Error(`Invalid registration for token: ${String(token)}`);
		}

		// Guardar instancia singleton si es necesario
		if (registration.lifecycle !== "transient") {
			this.instances.set(token, instance);
		}

		return instance;
	}

	/**
	 * Verifica si un servicio está registrado
	 */
	isRegistered<T>(token: ServiceToken<T>): boolean {
		return this.registrations.has(token) || (this.parent?.isRegistered(token) ?? false);
	}

	/**
	 * Obtiene el registro de un servicio
	 */
	getRegistration<T>(token: ServiceToken<T>): ServiceRegistration<T> | undefined {
		return this.registrations.get(token) || this.parent?.getRegistration(token);
	}

	/**
	 * Limpia instancias singleton
	 */
	reset(): void {
		this.instances.clear();
	}

	/**
	 * Crea un scope hijo
	 */
	createScope(): IApplicationContainer {
		return new ApplicationContainer(this);
	}

	/**
	 * Registra todos los servicios base de la aplicación
	 */
	registerCoreServices(): void {
		// Registros de ejemplo - en la práctica, esto vendría de una configuración
		this.registerCoreLLMServices();
		this.registerCoreStorageServices();
		this.registerCoreRetrievalServices();
		this.registerCoreKnowledgeServices();
		this.registerCoreParsingServices();
	}

	private registerCoreLLMServices(): void {
		// Registro de ejemplo para servicios de LLM
		// Estos serían reales en lugar de mocks
		/*
    this.register<ILLMService>({
      token: SERVICE_TOKENS.LLM_SERVICE,
      useClass: DependencyInjectionLLMService,
      deps: [SERVICE_TOKENS.LLM_PROVIDER],
      lifecycle: "singleton",
    });
    */
	}

	private registerCoreStorageServices(): void {
		// Registro de ejemplo para servicios de almacenamiento
		/*
    this.register<IVectorStore>({
      token: SERVICE_TOKENS.VECTOR_STORE,
      useClass: LanceDBVectorStore, // o cualquiera que sea el implementador real
      lifecycle: "singleton",
    });
    */
	}

	private registerCoreRetrievalServices(): void {
		// Registro de ejemplo para servicios de retrieval
		/*
    this.register<IRetrievalService>({
      token: SERVICE_TOKENS.RETRIEVAL_SERVICE,
      useClass: DependencyInjectionRetrievalService,
      deps: [
        SERVICE_TOKENS.VECTOR_STORE,
        SERVICE_TOKENS.KNOWLEDGE_REPOSITORY,
      ],
      lifecycle: "singleton",
    });
    */
	}

	private registerCoreKnowledgeServices(): void {
		// Registro de ejemplo para servicios de conocimiento
		/*
    this.register<IKnowledgeService>({
      token: SERVICE_TOKENS.KNOWLEDGE_SERVICE,
      useClass: DependencyInjectionKnowledgeService,
      deps: [
        SERVICE_TOKENS.KNOWLEDGE_REPOSITORY,
        SERVICE_TOKENS.VECTOR_STORE,
      ],
      lifecycle: "singleton",
    });
    */
	}

	private registerCoreParsingServices(): void {
		// Registro de ejemplo para servicios de parsing
		/*
    this.register<IParserRegistry>({
      token: SERVICE_TOKENS.PARSER_REGISTRY,
      useClass: ParserRegistryImplementation,
      lifecycle: "singleton",
    });
    */
	}
}

/**
 * Contenedor de aplicación singleton
 */
class ApplicationContainerSingleton {
	private static instance: ApplicationContainer;

	static getInstance(): ApplicationContainer {
		if (!ApplicationContainerSingleton.instance) {
			ApplicationContainerSingleton.instance = new ApplicationContainer();
		}
		return ApplicationContainerSingleton.instance;
	}

	static reset(): void {
		ApplicationContainerSingleton.instance = new ApplicationContainer();
	}
}

/**
 * Función helper para obtener el contenedor de aplicación
 */
export function getApplicationContainer(): ApplicationContainer {
	return ApplicationContainerSingleton.getInstance();
}

/**
 * Función helper para registrar servicios rápidamente
 */
export function registerService<T>(
	token: ServiceToken<T>,
	implementation: ServiceRegistration<T>,
): void {
	const container = getApplicationContainer();
	container.register(implementation);
}

/**
 * Función helper para resolver servicios rápidamente
 */
export function resolveService<T>(token: ServiceToken<T>): T {
	const container = getApplicationContainer();
	return container.resolve(token);
}
