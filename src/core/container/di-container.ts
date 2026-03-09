/**
 * Contenedor de Inyección de Dependencias
 * Basado en principios SOLID - DIP (Dependency Inversion Principle)
 *
 * Permite inyectar dependencias a través de interfaces en lugar de implementaciones concretas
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
	QueryPipelineBuilder,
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

export interface IServiceContainer {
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
	createScope(): IServiceContainer;
}

export class DIContainer implements IServiceContainer {
	private registrations = new Map<ServiceToken<any>, ServiceRegistration<any>>();
	private instances = new Map<ServiceToken<any>, any>();
	private parent?: DIContainer;

	constructor(parent?: DIContainer) {
		this.parent = parent;
	}

	register<T>(registration: ServiceRegistration<T>): void {
		this.registrations.set(registration.token, {
			token: registration.token,
			useClass: registration.useClass,
			useFactory: registration.useFactory,
			useValue: registration.useValue,
			deps: registration.deps,
			lifecycle: registration.lifecycle || "singleton",
		});
	}

	resolve<T>(token: ServiceToken<T>): T {
		// Verificar si ya existe instancia singleton
		if (this.instances.has(token)) {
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

		if ("useValue" in registration && registration.useValue !== undefined) {
			// Caso: uso de valor
			instance = registration.useValue;
		} else if ("useFactory" in registration && registration.useFactory) {
			// Caso: uso de factory
			const dependencies = registration.deps?.map((dep) => this.resolve(dep)) || [];
			instance = registration.useFactory(...dependencies);
		} else if ("useClass" in registration && registration.useClass) {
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

	isRegistered<T>(token: ServiceToken<T>): boolean {
		const localRegistered = this.registrations.has(token);
		const parentRegistered = this.parent?.isRegistered(token) ?? false;
		return localRegistered || parentRegistered;
	}

	getRegistration<T>(token: ServiceToken<T>): ServiceRegistration<T> | undefined {
		const localRegistration = this.registrations.get(token);
		if (localRegistration) {
			return localRegistration as ServiceRegistration<T>;
		}
		return this.parent?.getRegistration(token);
	}

	reset(): void {
		this.instances.clear();
	}

	createScope(): IServiceContainer {
		return new DIContainer(this);
	}
}

// Tokens de servicio estándar
export const SERVICE_TOKENS = {
	LLM_PROVIDER: Symbol("ILLMProvider"),
	LLM_SERVICE: Symbol("ILLMService"),
	VECTOR_STORE: Symbol("IVectorStore"),
	KNOWLEDGE_REPOSITORY: Symbol("IKnowledgeRepository"),
	CHUNK_REPOSITORY: Symbol("IChunkRepository"),
	PARSER_REGISTRY: Symbol("IParserRegistry"),
	RETRIEVAL_SERVICE: Symbol("IRetrievalService"),
	KNOWLEDGE_SERVICE: Symbol("IKnowledgeService"),
	QUERY_PIPELINE_BUILDER: Symbol("QueryPipelineBuilder"),
} as const;

// Tipos para los tokens
export type ServiceTokens = typeof SERVICE_TOKENS;
