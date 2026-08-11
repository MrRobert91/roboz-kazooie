export type CollectibleKind = 'energy-core' | 'memory-fragment' | 'gear' | (string & {});

export interface CollectibleDefinition {
  /** Stable across saves and level reloads, for example `sunny-yard/core-01`. */
  id: string;
  kind: CollectibleKind;
  worldId: string;
  value?: number;
  required?: boolean;
}

export interface CollectibleTotals {
  collected: number;
  available: number;
  value: number;
  availableValue: number;
}

export interface ProgressionSnapshot {
  schemaVersion: 1;
  collectedIds: string[];
}

export interface CollectibleCollectedEvent {
  definition: Readonly<CollectibleDefinition>;
  firstTime: true;
  worldTotals: CollectibleTotals;
  globalTotals: CollectibleTotals;
}

export type ProgressionListener = (event: CollectibleCollectedEvent) => void;

/**
 * Save-friendly source of truth for collectibles. Visual pickup objects should
 * query `isCollected` on spawn, then call `collect` exactly when their pickup
 * animation commits.
 */
export class ProgressionTracker {
  private readonly definitions = new Map<string, Readonly<CollectibleDefinition>>();
  private readonly collected = new Set<string>();
  private readonly listeners = new Set<ProgressionListener>();

  register(definition: CollectibleDefinition): void {
    validateDefinition(definition);
    if (this.definitions.has(definition.id)) throw new Error(`Duplicate collectible id: ${definition.id}`);
    this.definitions.set(definition.id, Object.freeze({ ...definition, value: definition.value ?? 1 }));
  }

  registerMany(definitions: readonly CollectibleDefinition[]): void {
    const ids = new Set<string>();
    for (const definition of definitions) {
      validateDefinition(definition);
      if (ids.has(definition.id) || this.definitions.has(definition.id)) {
        throw new Error(`Duplicate collectible id: ${definition.id}`);
      }
      ids.add(definition.id);
    }
    definitions.forEach((definition) => this.register(definition));
  }

  collect(id: string): boolean {
    const definition = this.definitions.get(id);
    if (!definition) throw new Error(`Unknown collectible id: ${id}`);
    if (this.collected.has(id)) return false;

    this.collected.add(id);
    const event: CollectibleCollectedEvent = {
      definition,
      firstTime: true,
      worldTotals: this.getTotals({ worldId: definition.worldId }),
      globalTotals: this.getTotals(),
    };
    for (const listener of this.listeners) listener(event);
    return true;
  }

  isCollected(id: string): boolean {
    return this.collected.has(id);
  }

  getTotals(filter: { worldId?: string; kind?: CollectibleKind } = {}): CollectibleTotals {
    let available = 0;
    let collected = 0;
    let value = 0;
    let availableValue = 0;
    for (const definition of this.definitions.values()) {
      if (filter.worldId && definition.worldId !== filter.worldId) continue;
      if (filter.kind && definition.kind !== filter.kind) continue;
      available += 1;
      availableValue += definition.value ?? 1;
      if (this.collected.has(definition.id)) {
        collected += 1;
        value += definition.value ?? 1;
      }
    }
    return { collected, available, value, availableValue };
  }

  getRemainingRequired(worldId: string): readonly Readonly<CollectibleDefinition>[] {
    return [...this.definitions.values()].filter(
      (definition) => definition.worldId === worldId && definition.required && !this.collected.has(definition.id),
    );
  }

  subscribe(listener: ProgressionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  toSnapshot(): ProgressionSnapshot {
    return { schemaVersion: 1, collectedIds: [...this.collected].sort() };
  }

  loadSnapshot(snapshot: ProgressionSnapshot): { loaded: number; ignored: string[] } {
    if (snapshot.schemaVersion !== 1) throw new Error(`Unsupported progression schema: ${snapshot.schemaVersion}`);
    this.collected.clear();
    const ignored: string[] = [];
    for (const id of new Set(snapshot.collectedIds)) {
      if (this.definitions.has(id)) this.collected.add(id);
      else ignored.push(id);
    }
    return { loaded: this.collected.size, ignored };
  }
}

function validateDefinition(definition: CollectibleDefinition): void {
  if (!definition.id.trim()) throw new Error('Collectible id cannot be empty.');
  if (!definition.worldId.trim()) throw new Error(`Collectible ${definition.id} requires a worldId.`);
  if (!Number.isFinite(definition.value ?? 1) || (definition.value ?? 1) <= 0) {
    throw new Error(`Collectible ${definition.id} value must be a finite positive number.`);
  }
}
