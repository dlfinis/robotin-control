/**
 * Knowledge Repository
 *
 * Repository para persistencia del Knowledge Graph en SQLite.
 * Maneja entidades, relaciones e inferencias.
 *
 * Capacidades:
 * - CRUD de entidades y relaciones
 * - Búsqueda por proyecto, tipo, nombre
 * - Gestión de confianza y evidencia
 * - Migraciones de schema
 */

import { Database } from "bun:sqlite";
import { getConfig } from "../../config";
import { getLogger } from "../../utils/logger";
import type {
	Entity,
	EntityType,
	Inference,
	Relation,
	RelationType,
} from "../knowledge/knowledge-inferencer";

const logger = getLogger().child({ module: "KnowledgeRepository" });

/**
 * Entity record from database
 */
export interface EntityRecord {
	id: string;
	project_id: string;
	name: string;
	type: EntityType;
	description?: string;
	attributes: Record<string, unknown>;
	sources: string[];
	confidence: number;
	aliases: string[];
	created_at: string;
	updated_at: string;
}

/**
 * Relation record from database
 */
export interface RelationRecord {
	id: string;
	project_id: string;
	source_id: string;
	target_id: string;
	type: RelationType;
	description: string;
	confidence: number;
	evidence: string[];
	metadata: {
		temporal?: boolean;
		causal?: boolean;
		bidirectional?: boolean;
	};
	created_at: string;
	updated_at: string;
}

/**
 * Inference record from database
 */
export interface InferenceRecord {
	id: string;
	project_id: string;
	type: Inference["type"];
	premises: string[];
	conclusion: string;
	confidence: number;
	entities: string[];
	explanation: string;
	sources: string[];
	created_at: string;
}

/**
 * Knowledge Repository
 */
export class KnowledgeRepository {
	private db: Database;
	private statements: Map<string, ReturnType<Database["prepare"]>>;

	constructor(dbPath?: string) {
		const config = getConfig();
		this.db = new Database(dbPath || config.databasePath);
		this.statements = new Map();

		this.initialize();
	}

	/**
	 * Initialize the repository
	 */
	private initialize(): void {
		this.db.exec("PRAGMA journal_mode = WAL");
		this.db.exec("PRAGMA foreign_keys = ON");

		this.createTables();
		this.prepareStatements();

		logger.info("KnowledgeRepository initialized");
	}

	/**
	 * Create knowledge tables
	 */
	private createTables(): void {
		// Knowledge entities table
		this.db.exec(`
			CREATE TABLE IF NOT EXISTS knowledge_entities (
				id TEXT PRIMARY KEY,
				project_id TEXT NOT NULL,
				name TEXT NOT NULL,
				type TEXT NOT NULL CHECK (type IN ('person', 'organization', 'location', 'concept', 'product', 'technology', 'process', 'metric', 'event', 'document', 'custom')),
				description TEXT,
				attributes JSON DEFAULT '{}',
				sources JSON DEFAULT '[]',
				confidence REAL DEFAULT 0.8 CHECK (confidence >= 0 AND confidence <= 1),
				aliases JSON DEFAULT '[]',
				created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
				updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
				FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
			)
		`);

		// Knowledge relations table
		this.db.exec(`
			CREATE TABLE IF NOT EXISTS knowledge_relations (
				id TEXT PRIMARY KEY,
				project_id TEXT NOT NULL,
				source_id TEXT NOT NULL,
				target_id TEXT NOT NULL,
				type TEXT NOT NULL CHECK (type IN ('is_a', 'part_of', 'uses', 'produces', 'depends_on', 'causes', 'enables', 'contradicts', 'similar_to', 'related_to', 'precedes', 'contains', 'custom')),
				description TEXT,
				confidence REAL DEFAULT 0.8 CHECK (confidence >= 0 AND confidence <= 1),
				evidence JSON DEFAULT '[]',
				metadata JSON DEFAULT '{}',
				created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
				updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
				FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
				FOREIGN KEY (source_id) REFERENCES knowledge_entities(id) ON DELETE CASCADE,
				FOREIGN KEY (target_id) REFERENCES knowledge_entities(id) ON DELETE CASCADE
			)
		`);

		// Knowledge inferences table
		this.db.exec(`
			CREATE TABLE IF NOT EXISTS knowledge_inferences (
				id TEXT PRIMARY KEY,
				project_id TEXT NOT NULL,
				type TEXT NOT NULL CHECK (type IN ('deductive', 'inductive', 'abductive', 'analogical')),
				premises JSON DEFAULT '[]',
				conclusion TEXT NOT NULL,
				confidence REAL DEFAULT 0.7 CHECK (confidence >= 0 AND confidence <= 1),
				entities JSON DEFAULT '[]',
				explanation TEXT,
				sources JSON DEFAULT '[]',
				created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
				FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
			)
		`);

		// Document-entity associations (for tracking which entities appear in which documents)
		this.db.exec(`
			CREATE TABLE IF NOT EXISTS document_entities (
				document_id TEXT NOT NULL,
				entity_id TEXT NOT NULL,
				mentions INTEGER DEFAULT 1,
				first_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
				last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
				PRIMARY KEY (document_id, entity_id),
				FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
				FOREIGN KEY (entity_id) REFERENCES knowledge_entities(id) ON DELETE CASCADE
			)
		`);

		// Create indexes
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_knowledge_entities_project ON knowledge_entities(project_id)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_knowledge_entities_type ON knowledge_entities(type)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_knowledge_entities_name ON knowledge_entities(name)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_knowledge_relations_project ON knowledge_relations(project_id)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_knowledge_relations_source ON knowledge_relations(source_id)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_knowledge_relations_target ON knowledge_relations(target_id)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_knowledge_inferences_project ON knowledge_inferences(project_id)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_document_entities_document ON document_entities(document_id)",
		);
		this.db.exec(
			"CREATE INDEX IF NOT EXISTS idx_document_entities_entity ON document_entities(entity_id)",
		);

		logger.debug("Knowledge tables created");
	}

	/**
	 * Prepare SQL statements
	 */
	private prepareStatements(): void {
		// Entity statements
		this.statements.set(
			"entity.insert",
			this.db.prepare(`
				INSERT INTO knowledge_entities (id, project_id, name, type, description, attributes, sources, confidence, aliases, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(id) DO UPDATE SET
					name = excluded.name,
					type = excluded.type,
					description = excluded.description,
					attributes = excluded.attributes,
					sources = excluded.sources,
					confidence = excluded.confidence,
					aliases = excluded.aliases,
					updated_at = excluded.updated_at
			`),
		);

		this.statements.set(
			"entity.getById",
			this.db.prepare("SELECT * FROM knowledge_entities WHERE id = ?"),
		);

		this.statements.set(
			"entity.getByProject",
			this.db.prepare(
				"SELECT * FROM knowledge_entities WHERE project_id = ? ORDER BY confidence DESC",
			),
		);

		this.statements.set(
			"entity.getByProjectAndType",
			this.db.prepare(
				"SELECT * FROM knowledge_entities WHERE project_id = ? AND type = ? ORDER BY confidence DESC",
			),
		);

		this.statements.set(
			"entity.searchByName",
			this.db.prepare(
				"SELECT * FROM knowledge_entities WHERE project_id = ? AND (name LIKE ? OR aliases LIKE ?)",
			),
		);

		this.statements.set(
			"entity.deleteByProject",
			this.db.prepare("DELETE FROM knowledge_entities WHERE project_id = ?"),
		);

		// Relation statements
		this.statements.set(
			"relation.insert",
			this.db.prepare(`
				INSERT INTO knowledge_relations (id, project_id, source_id, target_id, type, description, confidence, evidence, metadata, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(id) DO UPDATE SET
					type = excluded.type,
					description = excluded.description,
					confidence = excluded.confidence,
					evidence = excluded.evidence,
					metadata = excluded.metadata,
					updated_at = excluded.updated_at
			`),
		);

		this.statements.set(
			"relation.getByProject",
			this.db.prepare(
				"SELECT * FROM knowledge_relations WHERE project_id = ? ORDER BY confidence DESC",
			),
		);

		this.statements.set(
			"relation.getBySource",
			this.db.prepare(
				"SELECT * FROM knowledge_relations WHERE source_id = ? ORDER BY confidence DESC",
			),
		);

		this.statements.set(
			"relation.getByTarget",
			this.db.prepare(
				"SELECT * FROM knowledge_relations WHERE target_id = ? ORDER BY confidence DESC",
			),
		);

		this.statements.set(
			"relation.deleteByProject",
			this.db.prepare("DELETE FROM knowledge_relations WHERE project_id = ?"),
		);

		// Inference statements
		this.statements.set(
			"inference.insert",
			this.db.prepare(`
				INSERT INTO knowledge_inferences (id, project_id, type, premises, conclusion, confidence, entities, explanation, sources, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			`),
		);

		this.statements.set(
			"inference.getByProject",
			this.db.prepare(
				"SELECT * FROM knowledge_inferences WHERE project_id = ? ORDER BY confidence DESC",
			),
		);

		this.statements.set(
			"inference.deleteByProject",
			this.db.prepare("DELETE FROM knowledge_inferences WHERE project_id = ?"),
		);

		// Document-entity association statements
		this.statements.set(
			"documentEntity.upsert",
			this.db.prepare(`
				INSERT INTO document_entities (document_id, entity_id, mentions, first_seen_at, last_seen_at)
				VALUES (?, ?, 1, ?, ?)
				ON CONFLICT(document_id, entity_id) DO UPDATE SET
					mentions = mentions + 1,
					last_seen_at = excluded.last_seen_at
			`),
		);

		this.statements.set(
			"documentEntity.getByDocument",
			this.db.prepare("SELECT * FROM document_entities WHERE document_id = ?"),
		);

		this.statements.set(
			"documentEntity.getByEntity",
			this.db.prepare("SELECT * FROM document_entities WHERE entity_id = ?"),
		);

		logger.debug("Knowledge statements prepared");
	}

	// ==================== Entity Operations ====================

	/**
	 * Save an entity (insert or update)
	 */
	saveEntity(projectId: string, entity: Entity): void {
		const stmt = this.statements.get("entity.insert");
		if (!stmt) throw new Error("Statement not prepared: entity.insert");

		const now = new Date().toISOString();
		stmt.run(
			entity.id,
			projectId,
			entity.name,
			entity.type,
			entity.description || null,
			JSON.stringify(entity.attributes),
			JSON.stringify(entity.sources),
			entity.confidence,
			JSON.stringify(entity.aliases),
			now,
			now,
		);

		logger.debug({ entityId: entity.id, name: entity.name }, "Entity saved");
	}

	/**
	 * Save multiple entities in a transaction
	 */
	saveEntities(projectId: string, entities: Entity[]): void {
		const insert = this.db.transaction((ents: Entity[]) => {
			for (const entity of ents) {
				this.saveEntity(projectId, entity);
			}
		});

		insert(entities);
		logger.info({ projectId, count: entities.length }, "Entities saved in batch");
	}

	/**
	 * Get entity by ID
	 */
	getEntityById(entityId: string): Entity | null {
		const stmt = this.statements.get("entity.getById");
		if (!stmt) throw new Error("Statement not prepared: entity.getById");

		const record = stmt.get(entityId) as EntityRecord | undefined;
		if (!record) return null;

		return this.mapEntityRecord(record);
	}

	/**
	 * Get all entities for a project
	 */
	getEntitiesByProject(projectId: string, type?: EntityType): Entity[] {
		const stmt = type
			? this.statements.get("entity.getByProjectAndType")
			: this.statements.get("entity.getByProject");

		if (!stmt) throw new Error("Statement not prepared");

		const records = type
			? (stmt.all(projectId, type) as EntityRecord[])
			: (stmt.all(projectId) as EntityRecord[]);

		return records.map((r) => this.mapEntityRecord(r));
	}

	/**
	 * Search entities by name (partial match)
	 */
	searchEntities(projectId: string, query: string): Entity[] {
		const stmt = this.statements.get("entity.searchByName");
		if (!stmt) throw new Error("Statement not prepared: entity.searchByName");

		const pattern = `%${query}%`;
		const records = stmt.all(projectId, pattern, pattern) as EntityRecord[];

		return records.map((r) => this.mapEntityRecord(r));
	}

	/**
	 * Delete all entities for a project
	 */
	deleteEntitiesByProject(projectId: string): void {
		const stmt = this.statements.get("entity.deleteByProject");
		if (!stmt) throw new Error("Statement not prepared: entity.deleteByProject");

		const result = stmt.run(projectId);
		logger.info({ projectId, deleted: result.changes }, "Entities deleted");
	}

	// ==================== Relation Operations ====================

	/**
	 * Save a relation (insert or update)
	 */
	saveRelation(projectId: string, relation: Relation): void {
		const stmt = this.statements.get("relation.insert");
		if (!stmt) throw new Error("Statement not prepared: relation.insert");

		const now = new Date().toISOString();
		stmt.run(
			relation.id,
			projectId,
			relation.sourceId,
			relation.targetId,
			relation.type,
			relation.description,
			relation.confidence,
			JSON.stringify(relation.evidence),
			JSON.stringify(relation.metadata),
			now,
			now,
		);

		logger.debug({ relationId: relation.id }, "Relation saved");
	}

	/**
	 * Save multiple relations in a transaction
	 */
	saveRelations(projectId: string, relations: Relation[]): void {
		const insert = this.db.transaction((rels: Relation[]) => {
			for (const relation of rels) {
				this.saveRelation(projectId, relation);
			}
		});

		insert(relations);
		logger.info({ projectId, count: relations.length }, "Relations saved in batch");
	}

	/**
	 * Get all relations for a project
	 */
	getRelationsByProject(projectId: string): Relation[] {
		const stmt = this.statements.get("relation.getByProject");
		if (!stmt) throw new Error("Statement not prepared: relation.getByProject");

		const records = stmt.all(projectId) as RelationRecord[];
		return records.map((r) => this.mapRelationRecord(r));
	}

	/**
	 * Get relations by source entity
	 */
	getRelationsBySource(entityId: string): Relation[] {
		const stmt = this.statements.get("relation.getBySource");
		if (!stmt) throw new Error("Statement not prepared: relation.getBySource");

		const records = stmt.all(entityId) as RelationRecord[];
		return records.map((r) => this.mapRelationRecord(r));
	}

	/**
	 * Get relations by target entity
	 */
	getRelationsByTarget(entityId: string): Relation[] {
		const stmt = this.statements.get("relation.getByTarget");
		if (!stmt) throw new Error("Statement not prepared: relation.getByTarget");

		const records = stmt.all(entityId) as RelationRecord[];
		return records.map((r) => this.mapRelationRecord(r));
	}

	/**
	 * Delete all relations for a project
	 */
	deleteRelationsByProject(projectId: string): void {
		const stmt = this.statements.get("relation.deleteByProject");
		if (!stmt) throw new Error("Statement not prepared: relation.deleteByProject");

		const result = stmt.run(projectId);
		logger.info({ projectId, deleted: result.changes }, "Relations deleted");
	}

	// ==================== Inference Operations ====================

	/**
	 * Save an inference
	 */
	saveInference(projectId: string, inference: Inference): void {
		const stmt = this.statements.get("inference.insert");
		if (!stmt) throw new Error("Statement not prepared: inference.insert");

		const now = new Date().toISOString();
		stmt.run(
			inference.id,
			projectId,
			inference.type,
			JSON.stringify(inference.premises),
			inference.conclusion,
			inference.confidence,
			JSON.stringify(inference.entities),
			inference.explanation,
			JSON.stringify(inference.sources),
			now,
		);

		logger.debug({ inferenceId: inference.id }, "Inference saved");
	}

	/**
	 * Get all inferences for a project
	 */
	getInferencesByProject(projectId: string): Inference[] {
		const stmt = this.statements.get("inference.getByProject");
		if (!stmt) throw new Error("Statement not prepared: inference.getByProject");

		const records = stmt.all(projectId) as InferenceRecord[];
		return records.map((r) => this.mapInferenceRecord(r));
	}

	/**
	 * Delete all inferences for a project
	 */
	deleteInferencesByProject(projectId: string): void {
		const stmt = this.statements.get("inference.deleteByProject");
		if (!stmt) throw new Error("Statement not prepared: inference.deleteByProject");

		const result = stmt.run(projectId);
		logger.info({ projectId, deleted: result.changes }, "Inferences deleted");
	}

	// ==================== Document-Entity Operations ====================

	/**
	 * Associate an entity with a document
	 */
	associateEntityWithDocument(documentId: string, entityId: string): void {
		const stmt = this.statements.get("documentEntity.upsert");
		if (!stmt) throw new Error("Statement not prepared: documentEntity.upsert");

		const now = new Date().toISOString();
		stmt.run(documentId, entityId, now, now);
	}

	/**
	 * Get entities associated with a document
	 */
	getDocumentEntities(documentId: string): Array<{ entityId: string; mentions: number }> {
		const stmt = this.statements.get("documentEntity.getByDocument");
		if (!stmt) throw new Error("Statement not prepared: documentEntity.getByDocument");

		const records = stmt.all(documentId) as Array<{ entity_id: string; mentions: number }>;
		return records.map((r) => ({
			entityId: r.entity_id,
			mentions: r.mentions,
		}));
	}

	/**
	 * Get documents associated with an entity
	 */
	getEntityDocuments(entityId: string): Array<{ documentId: string; mentions: number }> {
		const stmt = this.statements.get("documentEntity.getByEntity");
		if (!stmt) throw new Error("Statement not prepared: documentEntity.getByEntity");

		const records = stmt.all(entityId) as Array<{ document_id: string; mentions: number }>;
		return records.map((r) => ({
			documentId: r.document_id,
			mentions: r.mentions,
		}));
	}

	// ==================== Bulk Operations ====================

	/**
	 * Save complete knowledge graph for a project
	 */
	saveKnowledgeGraph(
		projectId: string,
		entities: Entity[],
		relations: Relation[],
		inferences: Inference[] = [],
	): void {
		const saveAll = this.db.transaction(() => {
			// Delete existing data
			this.deleteEntitiesByProject(projectId);
			this.deleteRelationsByProject(projectId);
			this.deleteInferencesByProject(projectId);

			// Insert new data
			for (const entity of entities) {
				this.saveEntity(projectId, entity);
			}

			for (const relation of relations) {
				this.saveRelation(projectId, relation);
			}

			for (const inference of inferences) {
				this.saveInference(projectId, inference);
			}
		});

		saveAll();
		logger.info(
			{
				projectId,
				entities: entities.length,
				relations: relations.length,
				inferences: inferences.length,
			},
			"Knowledge graph saved",
		);
	}

	/**
	 * Load complete knowledge graph for a project
	 */
	loadKnowledgeGraph(projectId: string): {
		entities: Entity[];
		relations: Relation[];
		inferences: Inference[];
	} {
		const entities = this.getEntitiesByProject(projectId);
		const relations = this.getRelationsByProject(projectId);
		const inferences = this.getInferencesByProject(projectId);

		logger.info(
			{
				projectId,
				entities: entities.length,
				relations: relations.length,
				inferences: inferences.length,
			},
			"Knowledge graph loaded",
		);

		return { entities, relations, inferences };
	}

	/**
	 * Clear all knowledge data for a project
	 */
	clearKnowledgeGraph(projectId: string): void {
		const clearAll = this.db.transaction(() => {
			this.deleteEntitiesByProject(projectId);
			this.deleteRelationsByProject(projectId);
			this.deleteInferencesByProject(projectId);
		});

		clearAll();
		logger.info({ projectId }, "Knowledge graph cleared");
	}

	// ==================== Statistics ====================

	/**
	 * Get statistics for a project's knowledge graph
	 */
	getStatistics(projectId: string): {
		entityCount: number;
		relationCount: number;
		inferenceCount: number;
		entityTypes: Record<string, number>;
		avgEntityConfidence: number;
		avgRelationConfidence: number;
	} {
		const entities = this.getEntitiesByProject(projectId);
		const relations = this.getRelationsByProject(projectId);
		const inferences = this.getInferencesByProject(projectId);

		const entityTypes = entities.reduce(
			(acc, e) => {
				acc[e.type] = (acc[e.type] || 0) + 1;
				return acc;
			},
			{} as Record<string, number>,
		);

		const avgEntityConfidence =
			entities.length > 0
				? entities.reduce((sum, e) => sum + e.confidence, 0) / entities.length
				: 0;

		const avgRelationConfidence =
			relations.length > 0
				? relations.reduce((sum, r) => sum + r.confidence, 0) / relations.length
				: 0;

		return {
			entityCount: entities.length,
			relationCount: relations.length,
			inferenceCount: inferences.length,
			entityTypes,
			avgEntityConfidence,
			avgRelationConfidence,
		};
	}

	// ==================== Private Helpers ====================

	private mapEntityRecord(record: EntityRecord): Entity {
		return {
			id: record.id,
			name: record.name,
			type: record.type,
			description: record.description,
			attributes:
				typeof record.attributes === "string" ? JSON.parse(record.attributes) : record.attributes,
			sources: typeof record.sources === "string" ? JSON.parse(record.sources) : record.sources,
			confidence: record.confidence,
			aliases: typeof record.aliases === "string" ? JSON.parse(record.aliases) : record.aliases,
		};
	}

	private mapRelationRecord(record: RelationRecord): Relation {
		return {
			id: record.id,
			sourceId: record.source_id,
			targetId: record.target_id,
			type: record.type,
			description: record.description,
			confidence: record.confidence,
			evidence: typeof record.evidence === "string" ? JSON.parse(record.evidence) : record.evidence,
			metadata: typeof record.metadata === "string" ? JSON.parse(record.metadata) : record.metadata,
		};
	}

	private mapInferenceRecord(record: InferenceRecord): Inference {
		return {
			id: record.id,
			type: record.type,
			premises: typeof record.premises === "string" ? JSON.parse(record.premises) : record.premises,
			conclusion: record.conclusion,
			confidence: record.confidence,
			entities: typeof record.entities === "string" ? JSON.parse(record.entities) : record.entities,
			explanation: record.explanation,
			sources: typeof record.sources === "string" ? JSON.parse(record.sources) : record.sources,
		};
	}
}

// Singleton instance
let repositoryInstance: KnowledgeRepository | null = null;

/**
 * Get the KnowledgeRepository singleton
 */
export function getKnowledgeRepository(): KnowledgeRepository {
	if (!repositoryInstance) {
		repositoryInstance = new KnowledgeRepository();
	}
	return repositoryInstance;
}

/**
 * Reset the singleton (useful for testing)
 */
export function resetKnowledgeRepository(): void {
	repositoryInstance = null;
}
