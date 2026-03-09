/**
 * Contratos para el sistema de handlers
 * Basado en principios SOLID - ISP (Interface Segregation Principle)
 */

import type { QueryContext, QueryRequest, QueryResponse } from "./retrieval-contracts";

export interface IQueryHandler {
	/**
	 * Maneja una solicitud de query
	 */
	handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse>;

	/**
	 * Verifica si puede manejar la solicitud
	 */
	canHandle(request: QueryRequest): boolean;

	/**
	 * Establece el siguiente handler en la cadena
	 */
	setNext(handler: IQueryHandler): IQueryHandler;

	/**
	 * Obtiene la prioridad del handler (menor número = mayor prioridad)
	 */
	getPriority(): number;

	/**
	 * Obtiene el nombre del handler
	 */
	getName(): string;

	/**
	 * Verifica si el handler está habilitado
	 */
	isEnabled(): boolean;

	/**
	 * Obtiene las capacidades del handler
	 */
	getCapabilities(): HandlerCapabilities;
}

/**
 * Clase base abstracta para implementar handlers
 */
export abstract class AbstractQueryHandler implements IQueryHandler {
	protected nextHandler?: IQueryHandler;

	/**
	 * Método abstracto que debe implementar cada handler
	 */
	abstract handle(request: QueryRequest, context: QueryContext): Promise<QueryResponse>;

	/**
	 * Método abstracto para verificar si puede manejar la solicitud
	 */
	abstract canHandle(request: QueryRequest): boolean;

	/**
	 * Método abstracto para obtener la prioridad
	 */
	abstract getPriority(): number;

	/**
	 * Método abstracto para obtener el nombre
	 */
	abstract getName(): string;

	/**
	 * Método abstracto para verificar si está habilitado
	 */
	abstract isEnabled(): boolean;

	/**
	 * Método abstracto para obtener capacidades
	 */
	abstract getCapabilities(): HandlerCapabilities;

	/**
	 * Establece el siguiente handler en la cadena
	 */
	setNext(handler: IQueryHandler): IQueryHandler {
		this.nextHandler = handler;
		return handler;
	}

	/**
	 * Pasa la solicitud al siguiente handler en la cadena
	 */
	protected async passToNext(request: QueryRequest, context: QueryContext): Promise<QueryResponse> {
		if (this.nextHandler?.isEnabled()) {
			return this.nextHandler.handle(request, context);
		}
		throw new Error(
			`End of chain - no handler could process the request. Last handler: ${this.getName()}`,
		);
	}

	/**
	 * Verifica si este handler debe procesar la solicitud o pasarla al siguiente
	 */
	protected async processOrPass(
		request: QueryRequest,
		context: QueryContext,
		processor: () => Promise<QueryResponse>,
	): Promise<QueryResponse> {
		if (this.canHandle(request)) {
			return processor();
		}
		return this.passToNext(request, context);
	}
}

/**
 * Builder para construir cadenas de handlers
 */
export class QueryPipelineBuilder {
	private handlers: IQueryHandler[] = [];

	/**
	 * Agrega un handler al pipeline
	 */
	addHandler(handler: IQueryHandler): QueryPipelineBuilder {
		this.handlers.push(handler);
		return this;
	}

	/**
	 * Agrega múltiples handlers al pipeline
	 */
	addHandlers(handlers: IQueryHandler[]): QueryPipelineBuilder {
		this.handlers.push(...handlers);
		return this;
	}

	/**
	 * Agrega un handler al principio del pipeline
	 */
	prependHandler(handler: IQueryHandler): QueryPipelineBuilder {
		this.handlers.unshift(handler);
		return this;
	}

	/**
	 * Construye el pipeline encadenando los handlers
	 */
	build(): IQueryHandler {
		if (this.handlers.length === 0) {
			throw new Error("Pipeline must have at least one handler");
		}

		// Ordenar por prioridad (menor número = mayor prioridad)
		const sortedHandlers = [...this.handlers].sort((a, b) => a.getPriority() - b.getPriority());

		// Encadenar los handlers
		for (let i = 0; i < sortedHandlers.length - 1; i++) {
			sortedHandlers[i].setNext(sortedHandlers[i + 1]);
		}

		return sortedHandlers[0];
	}

	/**
	 * Limpia el pipeline
	 */
	clear(): void {
		this.handlers = [];
	}

	/**
	 * Obtiene los handlers actuales
	 */
	getHandlers(): IQueryHandler[] {
		return [...this.handlers];
	}

	/**
	 * Remueve un handler específico
	 */
	removeHandler(handler: IQueryHandler): QueryPipelineBuilder {
		this.handlers = this.handlers.filter((h) => h !== handler);
		return this;
	}

	/**
	 * Obtiene handlers por nombre
	 */
	getHandlersByName(name: string): IQueryHandler[] {
		return this.handlers.filter((h) => h.getName() === name);
	}
}

// Tipos auxiliares
export interface HandlerCapabilities {
	/**
	 * Tipo de operación que realiza el handler
	 */
	operationType: HandlerOperationType;

	/**
	 * Si el handler puede manejar solicitudes en paralelo
	 */
	supportsParallelExecution: boolean;

	/**
	 * Si el handler puede manejar solicitudes de forma asíncrona
	 */
	supportsAsyncExecution: boolean;

	/**
	 * Si el handler puede manejar múltiples tipos de queries
	 */
	supportsMultipleQueryTypes: boolean;

	/**
	 * Tiempo estimado de procesamiento en ms
	 */
	estimatedProcessingTimeMs: number;

	/**
	 * Requisitos de recursos
	 */
	resourceRequirements: ResourceRequirements;

	/**
	 * Si el handler puede fallar parcialmente (no detener la cadena)
	 */
	canFailGracefully: boolean;
}

export type HandlerOperationType =
	| "analysis" // Análisis de la query
	| "retrieval" // Recuperación de información
	| "knowledge" // Procesamiento de conocimiento
	| "synthesis" // Síntesis de respuesta
	| "validation" // Validación de resultados
	| "filtering" // Filtrado de resultados
	| "enrichment" // Enriquecimiento de contexto
	| "formatting" // Formateo de respuesta
	| "caching" // Gestión de caché
	| "logging" // Logging de operaciones
	| "monitoring" // Monitoreo de rendimiento
	| "custom"; // Tipo personalizado

export interface ResourceRequirements {
	/**
	 * Memoria requerida en MB
	 */
	memoryMB: number;

	/**
	 * CPU requerida en porcentaje
	 */
	cpuPercentage: number;

	/**
	 * Si requiere acceso a disco
	 */
	requiresDiskAccess: boolean;

	/**
	 * Si requiere acceso a red
	 */
	requiresNetworkAccess: boolean;

	/**
	 * Si requiere GPU
	 */
	requiresGPU: boolean;

	/**
	 * Tiempo de procesamiento máximo permitido
	 */
	maxProcessingTimeMs: number;
}
