/**
 * Knowledge Persistence Service
 *
 * Servicio de alto nivel para persistir y recuperar el knowledge graph.
 * Integra el KnowledgeRepository con los componentes del sistema de conocimiento.
 *
 * Capacidades:
 * - Persistir knowledge graph completo
 * - Cargar knowledge graph en memoria
 * - Sincronización incremental
 * - Migración de datos
 */

import type { ProjectId } from "../../models/types";
import {
	type KnowledgeRepository,
	getKnowledgeRepository,
} from "../repositories/knowledge-repository";
import { logger } from "../utils/logger";
import {
	type Entity,
	type Inference,
	type KnowledgeGraphInferencer,
	type Relation,
	getKnowledgeGraphInferencer,
} from "./knowledge-inferencer";

const COMPONENT = "KnowledgePersistence";

/**
 * Options for persistence operations
 */
export interface PersistenceOptions {
	includeInferences?: boolean;
	minConfidence?: number;
	batchSize?: number;
}

const DEFAULT_OPTIONS: PersistenceOptions = {
	includeInferences: true,
	minConfidence: 0.5,
	batchSize: 100,
};

/**
 * Knowledge Persistence Service
 */
export class KnowledgePersistenceService {
	private repository: KnowledgeRepository;
	private inferencer: KnowledgeGraphInferencer;

	constructor() {
		this.repository = getKnowledgeRepository();
		this.inferencer = getKnowledgeGraphInferencer();
	}

	/**
	 * Persist the current knowledge graph for a project
	 */
	async persistKnowledgeGraph(
		projectId: ProjectId,
		entities: Entity[],
		relations: Relation[],
		inferences: Inference[] = [],
		options: PersistenceOptions = {},
	): Promise<{
		entitiesSaved: number;
		relationsSaved: number;
		inferencesSaved: number;
		durationMs: number;
	}> {
		const startTime = Date.now();
		const opts = { ...DEFAULT_OPTIONS, ...options };

		logger.info(COMPONENT, "Persisting knowledge graph", {
			projectId,
			entities: entities.length,
			relations: relations.length,
			inferences: inferences.length,
		});

		try {
			// Filter by confidence if specified
			const filteredEntities = opts.minConfidence
				? entities.filter((e) => e.confidence >= opts.minConfidence!)
				: entities;

			const filteredRelations = opts.minConfidence
				? relations.filter((r) => r.confidence >= opts.minConfidence!)
				: relations;

			const filteredInferences =
				opts.includeInferences && opts.minConfidence
					? inferences.filter((i) => i.confidence >= opts.minConfidence!)
					: inferences;

			// Save to repository
			this.repository.saveKnowledgeGraph(
				projectId,
				filteredEntities,
				filteredRelations,
				opts.includeInferences ? filteredInferences : [],
			);

			const duration = Date.now() - startTime;

			logger.info(COMPONENT, "Knowledge graph persisted", {
				projectId,
				entitiesSaved: filteredEntities.length,
				relationsSaved: filteredRelations.length,
				inferencesSaved: filteredInferences.length,
				durationMs: duration,
			});

			return {
				entitiesSaved: filteredEntities.length,
				relationsSaved: filteredRelations.length,
				inferencesSaved: filteredInferences.length,
				durationMs: duration,
			};
		} catch (error) {
			logger.error(COMPONENT, "Failed to persist knowledge graph", { error, projectId });
			throw error;
		}
	}

	/**
	 * Load knowledge graph from persistence into memory
	 */
	async loadKnowledgeGraph(projectId: ProjectId): Promise<{
		entities: Entity[];
		relations: Relation[];
		inferences: Inference[];
		durationMs: number;
	}> {
		const startTime = Date.now();

		logger.info(COMPONENT, "Loading knowledge graph", { projectId });

		try {
			const { entities, relations, inferences } = this.repository.loadKnowledgeGraph(projectId);

			// Load into inferencer memory
			this.inferencer.loadKnowledgeBase(entities, relations);

			const duration = Date.now() - startTime;

			logger.info(COMPONENT, "Knowledge graph loaded", {
				projectId,
				entities: entities.length,
				relations: relations.length,
				inferences: inferences.length,
				durationMs: duration,
			});

			return {
				entities,
				relations,
				inferences,
				durationMs: duration,
			};
		} catch (error) {
			logger.error(COMPONENT, "Failed to load knowledge graph", { error, projectId });
			throw error;
		}
	}

	/**
	 * Check if a project has persisted knowledge
	 */
	hasKnowledgeGraph(projectId: ProjectId): boolean {
		const stats = this.repository.getStatistics(projectId);
		return stats.entityCount > 0 || stats.relationCount > 0;
	}

	/**
	 * Get statistics for a project's knowledge graph
	 */
	getStatistics(projectId: ProjectId) {
		return this.repository.getStatistics(projectId);
	}

	/**
	 * Clear all knowledge data for a project
	 */
	async clearKnowledgeGraph(projectId: ProjectId): Promise<void> {
		logger.info(COMPONENT, "Clearing knowledge graph", { projectId });

		try {
			this.repository.clearKnowledgeGraph(projectId);
			logger.info(COMPONENT, "Knowledge graph cleared", { projectId });
		} catch (error) {
			logger.error(COMPONENT, "Failed to clear knowledge graph", { error, projectId });
			throw error;
		}
	}

	/**
	 * Incrementally update knowledge graph with new entities/relations
	 */
	async incrementalUpdate(
		projectId: ProjectId,
		newEntities: Entity[],
		newRelations: Relation[],
		newInferences: Inference[] = [],
	): Promise<{
		entitiesAdded: number;
		relationsAdded: number;
		inferencesAdded: number;
	}> {
		logger.info(COMPONENT, "Incremental knowledge update", {
			projectId,
			newEntities: newEntities.length,
			newRelations: newRelations.length,
		});

		try {
			// Get existing data
			const existingEntities = this.repository.getEntitiesByProject(projectId);
			const existingEntityIds = new Set(existingEntities.map((e) => e.id));

			const existingRelations = this.repository.getRelationsByProject(projectId);
			const existingRelationIds = new Set(existingRelations.map((r) => r.id));

			// Filter only new items
			const entitiesToAdd = newEntities.filter((e) => !existingEntityIds.has(e.id));
			const relationsToAdd = newRelations.filter((r) => !existingRelationIds.has(r.id));

			// Save new items
			for (const entity of entitiesToAdd) {
				this.repository.saveEntity(projectId, entity);
			}

			for (const relation of relationsToAdd) {
				this.repository.saveRelation(projectId, relation);
			}

			for (const inference of newInferences) {
				this.repository.saveInference(projectId, inference);
			}

			logger.info(COMPONENT, "Incremental update completed", {
				projectId,
				entitiesAdded: entitiesToAdd.length,
				relationsAdded: relationsToAdd.length,
				inferencesAdded: newInferences.length,
			});

			return {
				entitiesAdded: entitiesToAdd.length,
				relationsAdded: relationsToAdd.length,
				inferencesAdded: newInferences.length,
			};
		} catch (error) {
			logger.error(COMPONENT, "Incremental update failed", { error, projectId });
			throw error;
		}
	}

	/**
	 * Export knowledge graph to JSON
	 */
	async exportToJSON(projectId: ProjectId): Promise<{
		entities: Entity[];
		relations: Relation[];
		inferences: Inference[];
		exportedAt: string;
	}> {
		const { entities, relations, inferences } = this.repository.loadKnowledgeGraph(projectId);

		return {
			entities,
			relations,
			inferences,
			exportedAt: new Date().toISOString(),
		};
	}

	/**
	 * Import knowledge graph from JSON
	 */
	async importFromJSON(
		projectId: ProjectId,
		data: {
			entities: Entity[];
			relations: Relation[];
			inferences?: Inference[];
		},
		options: { clearExisting?: boolean } = {},
	): Promise<{
		entitiesImported: number;
		relationsImported: number;
		inferencesImported: number;
	}> {
		logger.info(COMPONENT, "Importing knowledge graph from JSON", {
			projectId,
			entities: data.entities.length,
			relations: data.relations.length,
			clearExisting: options.clearExisting,
		});

		try {
			if (options.clearExisting) {
				this.repository.clearKnowledgeGraph(projectId);
			}

			this.repository.saveKnowledgeGraph(
				projectId,
				data.entities,
				data.relations,
				data.inferences || [],
			);

			return {
				entitiesImported: data.entities.length,
				relationsImported: data.relations.length,
				inferencesImported: data.inferences?.length || 0,
			};
		} catch (error) {
			logger.error(COMPONENT, "Import failed", { error, projectId });
			throw error;
		}
	}

	/**
	 * Search entities across all projects (admin only)
	 */
	async searchEntities(projectId: ProjectId, query: string): Promise<Entity[]> {
		return this.repository.searchEntities(projectId, query);
	}

	/**
	 * Get related entities for a given entity
	 */
	async getRelatedEntities(entityId: string): Promise<{
		outgoing: Array<{ entity: Entity; relation: Relation }>;
		incoming: Array<{ entity: Entity; relation: Relation }>;
	}> {
		const entity = this.repository.getEntityById(entityId);
		if (!entity) {
			return { outgoing: [], incoming: [] };
		}

		const outgoingRelations = this.repository.getRelationsBySource(entityId);
		const incomingRelations = this.repository.getRelationsByTarget(entityId);

		const outgoing = outgoingRelations
			.map((relation) => {
				const targetEntity = this.repository.getEntityById(relation.targetId);
				return { entity: targetEntity!, relation };
			})
			.filter((item) => item.entity !== null);

		const incoming = incomingRelations
			.map((relation) => {
				const sourceEntity = this.repository.getEntityById(relation.sourceId);
				return { entity: sourceEntity!, relation };
			})
			.filter((item) => item.entity !== null);

		return { outgoing, incoming };
	}
}

// Singleton instance
let serviceInstance: KnowledgePersistenceService | null = null;

/**
 * Get the KnowledgePersistenceService singleton
 */
export function getKnowledgePersistenceService(): KnowledgePersistenceService {
	if (!serviceInstance) {
		serviceInstance = new KnowledgePersistenceService();
	}
	return serviceInstance;
}

/**
 * Reset the singleton (useful for testing)
 */
export function resetKnowledgePersistenceService(): void {
	serviceInstance = null;
}
