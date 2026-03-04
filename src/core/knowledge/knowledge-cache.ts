/**
 * Knowledge Cache
 *
 * Sistema de caching para el Knowledge System.
 * Optimiza el rendimiento al almacenar en memoria:
 * - Resultados de inferencias
 * - Entidades y relaciones frecuentes
 * - Queries procesadas
 *
 * Estrategias:
 * - LRU (Least Recently Used) eviction
 * - TTL (Time To Live) para expiración
 * - Invalidación selectiva por proyecto
 * - Tamaño máximo configurable
 */

import type { ProjectId } from "../../models/types";
import { logger } from "../utils/logger";
import type { Entity, Inference, Relation } from "./knowledge-inferencer";
import type { KnowledgeResponse } from "./knowledge-integration";

const COMPONENT = "KnowledgeCache";

/**
 * Cache entry with metadata
 */
interface CacheEntry<T> {
	value: T;
	timestamp: number;
	accessCount: number;
	lastAccessed: number;
}

/**
 * Cache configuration
 */
export interface CacheConfig {
	maxSize: number;
	defaultTTL: number;
	checkInterval: number;
	enabled: boolean;
}

const DEFAULT_CONFIG: CacheConfig = {
	maxSize: 1000,
	defaultTTL: 5 * 60 * 1000, // 5 minutes
	checkInterval: 60 * 1000, // 1 minute
	enabled: true,
};

/**
 * Knowledge Cache
 */
export class KnowledgeCache {
	private config: CacheConfig;
	private inferenceCache: Map<string, CacheEntry<KnowledgeResponse>>;
	private entityCache: Map<string, CacheEntry<Entity>>;
	private relationCache: Map<string, CacheEntry<Relation[]>>;
	private queryCache: Map<string, CacheEntry<string[]>>; // query -> entity IDs
	private cleanupInterval?: Timer;

	constructor(config: Partial<CacheConfig> = {}) {
		this.config = { ...DEFAULT_CONFIG, ...config };
		this.inferenceCache = new Map();
		this.entityCache = new Map();
		this.relationCache = new Map();
		this.queryCache = new Map();

		if (this.config.enabled) {
			this.startCleanupInterval();
		}

		logger.info(COMPONENT, "KnowledgeCache initialized", {
			maxSize: this.config.maxSize,
			ttl: this.config.defaultTTL,
			enabled: this.config.enabled,
		});
	}

	/**
	 * Get cached inference result
	 */
	getInference(query: string): KnowledgeResponse | undefined {
		if (!this.config.enabled) return undefined;

		const key = this.normalizeKey(query);
		const entry = this.inferenceCache.get(key);

		if (!entry) return undefined;

		// Check TTL
		if (this.isExpired(entry)) {
			this.inferenceCache.delete(key);
			return undefined;
		}

		// Update access metadata
		entry.accessCount++;
		entry.lastAccessed = Date.now();

		logger.debug(COMPONENT, "Cache hit: inference", { query: query.slice(0, 50) });
		return entry.value;
	}

	/**
	 * Set cached inference result
	 */
	setInference(query: string, response: KnowledgeResponse, ttl?: number): void {
		if (!this.config.enabled) return;

		const key = this.normalizeKey(query);

		// Evict if at capacity
		if (this.inferenceCache.size >= this.config.maxSize) {
			this.evictLRU(this.inferenceCache);
		}

		this.inferenceCache.set(key, {
			value: response,
			timestamp: Date.now(),
			accessCount: 1,
			lastAccessed: Date.now(),
		});

		logger.debug(COMPONENT, "Cache set: inference", {
			query: query.slice(0, 50),
			ttl: ttl || this.config.defaultTTL,
		});
	}

	/**
	 * Get cached entity
	 */
	getEntity(entityId: string): Entity | undefined {
		if (!this.config.enabled) return undefined;

		const entry = this.entityCache.get(entityId);

		if (!entry || this.isExpired(entry)) {
			if (entry) this.entityCache.delete(entityId);
			return undefined;
		}

		entry.accessCount++;
		entry.lastAccessed = Date.now();

		return entry.value;
	}

	/**
	 * Set cached entity
	 */
	setEntity(entity: Entity, ttl?: number): void {
		if (!this.config.enabled) return;

		if (this.entityCache.size >= this.config.maxSize) {
			this.evictLRU(this.entityCache);
		}

		this.entityCache.set(entity.id, {
			value: entity,
			timestamp: Date.now(),
			accessCount: 1,
			lastAccessed: Date.now(),
		});
	}

	/**
	 * Get cached relations for an entity
	 */
	getRelations(entityId: string): Relation[] | undefined {
		if (!this.config.enabled) return undefined;

		const entry = this.relationCache.get(entityId);

		if (!entry || this.isExpired(entry)) {
			if (entry) this.relationCache.delete(entityId);
			return undefined;
		}

		entry.accessCount++;
		entry.lastAccessed = Date.now();

		return entry.value;
	}

	/**
	 * Set cached relations
	 */
	setRelations(entityId: string, relations: Relation[], ttl?: number): void {
		if (!this.config.enabled) return;

		if (this.relationCache.size >= this.config.maxSize) {
			this.evictLRU(this.relationCache);
		}

		this.relationCache.set(entityId, {
			value: relations,
			timestamp: Date.now(),
			accessCount: 1,
			lastAccessed: Date.now(),
		});
	}

	/**
	 * Get cached query result (entity IDs)
	 */
	getQueryResult(query: string): string[] | undefined {
		if (!this.config.enabled) return undefined;

		const key = this.normalizeKey(query);
		const entry = this.queryCache.get(key);

		if (!entry || this.isExpired(entry)) {
			if (entry) this.queryCache.delete(key);
			return undefined;
		}

		entry.accessCount++;
		entry.lastAccessed = Date.now();

		return entry.value;
	}

	/**
	 * Set cached query result
	 */
	setQueryResult(query: string, entityIds: string[], ttl?: number): void {
		if (!this.config.enabled) return;

		const key = this.normalizeKey(query);

		if (this.queryCache.size >= this.config.maxSize) {
			this.evictLRU(this.queryCache);
		}

		this.queryCache.set(key, {
			value: entityIds,
			timestamp: Date.now(),
			accessCount: 1,
			lastAccessed: Date.now(),
		});
	}

	/**
	 * Invalidate all cache entries for a project
	 */
	invalidateProject(projectId: ProjectId): void {
		logger.info(COMPONENT, "Invalidating project cache", { projectId });

		// Invalidate inference cache
		for (const [key, entry] of this.inferenceCache) {
			if (this.entryBelongsToProject(entry.value, projectId)) {
				this.inferenceCache.delete(key);
			}
		}

		// Invalidate query cache
		this.queryCache.clear();

		// Note: Entity and relation caches are cleared selectively
		// when entities/relations are updated, not here

		logger.debug(COMPONENT, "Project cache invalidated", { projectId });
	}

	/**
	 * Invalidate specific entity
	 */
	invalidateEntity(entityId: string): void {
		this.entityCache.delete(entityId);
		this.relationCache.delete(entityId);

		// Also invalidate queries that might reference this entity
		this.queryCache.clear();

		logger.debug(COMPONENT, "Entity cache invalidated", { entityId });
	}

	/**
	 * Clear all caches
	 */
	clearAll(): void {
		this.inferenceCache.clear();
		this.entityCache.clear();
		this.relationCache.clear();
		this.queryCache.clear();

		logger.info(COMPONENT, "All caches cleared");
	}

	/**
	 * Get cache statistics
	 */
	getStats(): {
		inferenceCacheSize: number;
		entityCacheSize: number;
		relationCacheSize: number;
		queryCacheSize: number;
		totalEntries: number;
		hitRate: number;
	} {
		const totalEntries =
			this.inferenceCache.size +
			this.entityCache.size +
			this.relationCache.size +
			this.queryCache.size;

		return {
			inferenceCacheSize: this.inferenceCache.size,
			entityCacheSize: this.entityCache.size,
			relationCacheSize: this.relationCache.size,
			queryCacheSize: this.queryCache.size,
			totalEntries,
			hitRate: this.calculateHitRate(),
		};
	}

	/**
	 * Dispose of the cache and stop cleanup interval
	 */
	dispose(): void {
		if (this.cleanupInterval) {
			clearInterval(this.cleanupInterval);
		}
		this.clearAll();
		logger.info(COMPONENT, "KnowledgeCache disposed");
	}

	// ==================== Private Methods ====================

	private normalizeKey(query: string): string {
		return query.toLowerCase().trim().replace(/\s+/g, " ");
	}

	private isExpired<T>(entry: CacheEntry<T>): boolean {
		return Date.now() - entry.timestamp > this.config.defaultTTL;
	}

	private evictLRU<T>(cache: Map<string, CacheEntry<T>>): void {
		let oldestKey: string | undefined;
		let oldestTime = Number.POSITIVE_INFINITY;

		for (const [key, entry] of cache) {
			if (entry.lastAccessed < oldestTime) {
				oldestTime = entry.lastAccessed;
				oldestKey = key;
			}
		}

		if (oldestKey) {
			cache.delete(oldestKey);
			logger.debug(COMPONENT, "Cache eviction: LRU", { key: oldestKey.slice(0, 50) });
		}
	}

	private entryBelongsToProject(response: KnowledgeResponse, projectId: ProjectId): boolean {
		// Check if any source in the response belongs to the project
		return response.sources.some((s) => s.docId.startsWith(projectId));
	}

	private calculateHitRate(): number {
		// Simplified hit rate calculation
		// In production, you'd track hits vs misses
		return 0;
	}

	private startCleanupInterval(): void {
		this.cleanupInterval = setInterval(() => {
			this.cleanupExpired();
		}, this.config.checkInterval);
	}

	private cleanupExpired(): void {
		const now = Date.now();
		let cleaned = 0;

		// Clean inference cache
		for (const [key, entry] of this.inferenceCache) {
			if (now - entry.timestamp > this.config.defaultTTL) {
				this.inferenceCache.delete(key);
				cleaned++;
			}
		}

		// Clean entity cache
		for (const [key, entry] of this.entityCache) {
			if (now - entry.timestamp > this.config.defaultTTL) {
				this.entityCache.delete(key);
				cleaned++;
			}
		}

		// Clean relation cache
		for (const [key, entry] of this.relationCache) {
			if (now - entry.timestamp > this.config.defaultTTL) {
				this.relationCache.delete(key);
				cleaned++;
			}
		}

		// Clean query cache
		for (const [key, entry] of this.queryCache) {
			if (now - entry.timestamp > this.config.defaultTTL) {
				this.queryCache.delete(key);
				cleaned++;
			}
		}

		if (cleaned > 0) {
			logger.debug(COMPONENT, "Cache cleanup completed", { cleaned });
		}
	}
}

// Singleton instance
let cacheInstance: KnowledgeCache | null = null;

/**
 * Get the KnowledgeCache singleton
 */
export function getKnowledgeCache(config?: Partial<CacheConfig>): KnowledgeCache {
	if (!cacheInstance) {
		cacheInstance = new KnowledgeCache(config);
	}
	return cacheInstance;
}

/**
 * Reset the singleton (useful for testing)
 */
export function resetKnowledgeCache(): void {
	if (cacheInstance) {
		cacheInstance.dispose();
	}
	cacheInstance = null;
}
