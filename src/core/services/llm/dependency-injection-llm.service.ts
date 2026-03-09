/**
 * Servicio de LLM con Inyección de Dependencias
 * Basado en principios SOLID - DIP (Dependency Inversion Principle)
 *
 * Implementa ILLMService con inyección de ILLMProvider
 */

import type {
	Context,
	GenerateOptions,
	GenerationResult,
	ILLMProvider,
	ILLMService,
	LLMConfig,
	ProviderCapabilities,
	QueryRequest,
	Response,
	ResponseMetadata,
	Source,
	TokenUsage,
} from "../../contracts";

const logger = console; // Usando logger temporal, debería ser reemplazado por el logger real

export class DependencyInjectionLLMService implements ILLMService {
	private readonly defaultProvider: ILLMProvider;
	private readonly availableProviders: Map<string, ILLMProvider>;

	constructor(defaultProvider: ILLMProvider, additionalProviders: ILLMProvider[] = []) {
		this.defaultProvider = defaultProvider;
		this.availableProviders = new Map<string, ILLMProvider>();

		// Registrar proveedor por defecto
		this.availableProviders.set(defaultProvider.getName(), defaultProvider);

		// Registrar proveedores adicionales
		for (const provider of additionalProviders) {
			this.availableProviders.set(provider.getName(), provider);
		}
	}

	/**
	 * Genera una respuesta para una query dada
	 */
	async generateResponse(query: QueryRequest, context: Context): Promise<Response> {
		const { query: queryString, options } = query;

		try {
			// Usar el proveedor por defecto o seleccionar según contexto
			const provider = this.selectProvider(context);
			const result = await provider.generate(queryString, options);

			logger.info(
				{
					provider: provider.getName(),
					model: result.model,
					tokens: result.usage?.totalTokens,
				},
				"LLM response generated",
			);

			return {
				content: result.content,
				sources: [], // Las fuentes se agregarían desde el contexto de retrieval
				metadata: {
					provider: provider.getName(),
					model: result.model,
					usage: result.usage,
					timestamp: result.timestamp,
				},
			};
		} catch (error) {
			logger.error({ error, query: queryString }, "LLM generation failed");
			throw error;
		}
	}

	/**
	 * Obtiene las capacidades del servicio (del proveedor por defecto)
	 */
	getCapabilities(): ProviderCapabilities {
		return (
			this.defaultProvider.getCapabilities?.() || {
				streaming: false,
				functionCalling: false,
				jsonMode: false,
				maxContextLength: 4096,
			}
		);
	}

	/**
	 * Obtiene el proveedor actual
	 */
	getProvider(): ILLMProvider {
		return this.defaultProvider;
	}

	/**
	 * Selecciona un proveedor basado en el contexto
	 */
	private selectProvider(context: Context): ILLMProvider {
		// Si hay un proveedor específico en el contexto, usarlo
		if (context?.provider) {
			const provider = this.availableProviders.get(context.provider);
			if (provider) {
				return provider;
			}
		}

		// Si hay un modelo específico en las opciones, buscar proveedor compatible
		if (context?.options?.model) {
			for (const [name, provider] of this.availableProviders) {
				if (provider.supports(context.options.model)) {
					logger.debug(
						{ provider: name, model: context.options.model },
						"Selected provider for model",
					);
					return provider;
				}
			}
		}

		// Usar proveedor por defecto
		return this.defaultProvider;
	}

	/**
	 * Obtiene un proveedor por nombre
	 */
	getProviderByName(name: string): ILLMProvider | undefined {
		return this.availableProviders.get(name);
	}

	/**
	 * Obtiene todos los proveedores disponibles
	 */
	getAllProviders(): ILLMProvider[] {
		return Array.from(this.availableProviders.values());
	}

	/**
	 * Registra un nuevo proveedor
	 */
	registerProvider(provider: ILLMProvider): void {
		this.availableProviders.set(provider.getName(), provider);
		logger.info({ provider: provider.getName() }, "Provider registered");
	}

	/**
	 * Valida la configuración de un proveedor
	 */
	validateProviderConfig(providerName: string, config: LLMConfig): boolean {
		const provider = this.availableProviders.get(providerName);
		if (!provider) {
			logger.warn({ provider: providerName }, "Provider not found for validation");
			return false;
		}

		return provider.validateConfig(config);
	}
}

/**
 * Adaptador para servicios de LLM legados
 */
export class LegacyLLMProviderAdapter implements ILLMProvider {
	private readonly legacyService: any; // Referencia al servicio LLM existente
	private readonly name: string;
	private readonly capabilities: ProviderCapabilities;

	constructor(legacyService: any, name: string, capabilities?: Partial<ProviderCapabilities>) {
		this.legacyService = legacyService;
		this.name = name;
		this.capabilities = {
			streaming: false,
			functionCalling: false,
			jsonMode: false,
			maxContextLength: 4096,
			...capabilities,
		};
	}

	async generate(prompt: string, options?: GenerateOptions): Promise<GenerationResult> {
		// Adaptar la llamada al servicio legacy
		try {
			// Adaptar la llamada dependiendo de la interfaz del servicio legacy
			const result = await this.legacyService.generate(prompt, options || {});

			return {
				content: result.content || result.response?.content || "",
				usage: result.usage as TokenUsage,
				model: result.model || result.response?.model || "unknown",
				timestamp: result.timestamp || new Date(),
				finishReason: result.finishReason || result.response?.finish_reason,
			};
		} catch (error) {
			logger.error({ error, prompt }, "Legacy provider generation failed");
			throw error;
		}
	}

	supports(model: string): boolean {
		// Implementación específica por proveedor
		// Esta lógica dependerá del proveedor específico
		return true; // Por defecto, asumimos que soporta cualquier modelo
	}

	validateConfig(config: LLMConfig): boolean {
		if (!config.apiKey) {
			return false;
		}

		// Validación específica del proveedor
		return this.legacyService.validateConfig?.(config) ?? true;
	}

	getName(): string {
		return this.name;
	}

	getCapabilities(): ProviderCapabilities {
		return this.capabilities;
	}
}

/**
 * Factoría para crear servicios de LLM con inyección de dependencias
 */
export class LLMServiceFactory {
	static createWithDefaultProvider(
		defaultProvider: ILLMProvider,
		additionalProviders: ILLMProvider[] = [],
	): ILLMService {
		return new DependencyInjectionLLMService(defaultProvider, additionalProviders);
	}

	static createWithLegacyAdapter(legacyLLMService: any): ILLMService {
		const adapter = new LegacyLLMProviderAdapter(
			legacyLLMService,
			"legacy-adapter",
			{ maxContextLength: 128000 }, // Ajustar según el servicio legacy
		);

		return new DependencyInjectionLLMService(adapter);
	}
}
