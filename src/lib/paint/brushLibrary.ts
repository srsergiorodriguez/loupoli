import {
  BRUSH_PRESETS,
  type BrushPreset
} from './presets';

/** Brush-character settings independent of size, opacity, and color. */
export interface BrushCharacter {
  readonly hardness: number;
  readonly smoothing: number;
  readonly spacing: number;
  readonly noise: number;
  readonly pressureCurve: number;
  readonly pressureMin: number;
  readonly pressureOpacity: boolean;
  readonly tiltEnabled: boolean;
  readonly taperIn: number;
}

/** One built-in or user-authored brush in the app-level library. */
export interface PaintBrushDefinition extends BrushCharacter {
  readonly id: string;
  readonly name: string;
  readonly builtIn: boolean;
}

/** Minimal localStorage surface, injectable for tests. */
export interface BrushStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_KEY = 'loupoli.paint-brushes.v1';
const MAX_CUSTOM_BRUSHES = 64;
let nextCustomId = 1;

function normalizeCharacter(
  value: Partial<BrushCharacter>
): BrushCharacter {
  const clamp = (input: unknown, min: number, max: number, fallback: number): number => {
    const number = typeof input === 'number' && Number.isFinite(input) ? input : fallback;
    return Math.min(max, Math.max(min, number));
  };
  return {
    hardness: clamp(value.hardness, 0, 1, 0.7),
    smoothing: clamp(value.smoothing, 0, 0.96, 0.25),
    spacing: clamp(value.spacing, 0.02, 2, 0.25),
    noise: clamp(value.noise, 0, 1, 0),
    pressureCurve: clamp(value.pressureCurve, 0.2, 4, 1),
    pressureMin: clamp(value.pressureMin, 0, 0.95, 0.35),
    pressureOpacity: value.pressureOpacity === true,
    tiltEnabled: value.tiltEnabled !== false,
    taperIn: Math.round(clamp(value.taperIn, 0, 256, 0))
  };
}

function normalizeName(name: string, fallback: string): string {
  const trimmed = name.trim().slice(0, 48);
  return trimmed.length > 0 ? trimmed : fallback;
}

function customId(): string {
  const id = `brush-custom-${Date.now().toString(36)}-${nextCustomId}`;
  nextCustomId += 1;
  return id;
}

function fromPreset(preset: BrushPreset): PaintBrushDefinition {
  return {
    id: preset.id,
    name: preset.label,
    builtIn: true,
    hardness: preset.hardness,
    smoothing: preset.smoothing,
    spacing: preset.spacing,
    noise: preset.noise,
    pressureCurve: preset.pressureCurve,
    pressureMin: preset.pressureMin,
    pressureOpacity: preset.pressureOpacity,
    tiltEnabled: preset.tiltEnabled,
    taperIn: preset.taperIn
  };
}

/** Built-in brushes are immutable and always precede custom brushes. */
export const BUILTIN_BRUSHES: readonly PaintBrushDefinition[] =
  BRUSH_PRESETS.map(fromPreset);

/** App-level brush library with versioned localStorage persistence. */
export class BrushLibrary {
  private customs: PaintBrushDefinition[] = [];
  private readonly storage: BrushStorage | null;

  constructor(storage?: BrushStorage | null) {
    this.storage =
      storage ??
      (typeof localStorage !== 'undefined' ? localStorage : null);
    this.load();
  }

  /** Built-ins first, then custom brushes in creation order. */
  list(): readonly PaintBrushDefinition[] {
    return [...BUILTIN_BRUSHES, ...this.customs];
  }

  /** Find one brush by stable id. */
  get(id: string): PaintBrushDefinition | null {
    return this.list().find((brush) => brush.id === id) ?? null;
  }

  /** Save a new custom brush or update an existing custom brush. */
  saveCustom(
    id: string | null,
    name: string,
    character: BrushCharacter
  ): PaintBrushDefinition {
    const normalized = normalizeCharacter(character);
    const existing =
      id === null ? undefined : this.customs.find((brush) => brush.id === id);
    if (id !== null && !existing) {
      throw new Error('Only custom brushes can be updated.');
    }
    if (!existing && this.customs.length >= MAX_CUSTOM_BRUSHES) {
      throw new Error(`The brush library is limited to ${MAX_CUSTOM_BRUSHES} custom brushes.`);
    }
    const brush: PaintBrushDefinition = {
      ...normalized,
      id: existing?.id ?? customId(),
      name: normalizeName(name, 'Custom brush'),
      builtIn: false
    };
    if (existing) {
      const index = this.customs.indexOf(existing);
      this.customs[index] = brush;
    } else {
      this.customs.push(brush);
    }
    this.persist();
    return brush;
  }
  /** Delete one custom brush. Built-ins are immutable. */
  removeCustom(id: string): boolean {
    const before = this.customs.length;
    this.customs = this.customs.filter((brush) => brush.id !== id);
    if (this.customs.length === before) {
      return false;
    }
    this.persist();
    return true;
  }

  /** Validate loaded custom data and discard malformed entries. */
  private load(): void {
    if (!this.storage) {
      return;
    }
    let raw: string | null;
    try {
      raw = this.storage.getItem(STORAGE_KEY);
    } catch {
      return;
    }
    if (!raw) {
      return;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return;
      }
      const seen = new Set(BUILTIN_BRUSHES.map((brush) => brush.id));
      for (const entry of parsed) {
        if (!entry || typeof entry !== 'object') {
          continue;
        }
        const record = entry as Partial<PaintBrushDefinition>;
        if (
          typeof record.id !== 'string' ||
          !record.id.startsWith('brush-custom-') ||
          seen.has(record.id)
        ) {
          continue;
        }
        const character = normalizeCharacter(record);
        const brush: PaintBrushDefinition = {
          ...character,
          id: record.id,
          name:
            typeof record.name === 'string'
              ? normalizeName(record.name, 'Custom brush')
              : 'Custom brush',
          builtIn: false
        };
        this.customs.push(brush);
        seen.add(brush.id);
        if (this.customs.length >= MAX_CUSTOM_BRUSHES) {
          break;
        }
      }
    } catch {
      // Corrupt storage falls back to built-ins only.
    }
  }

  private persist(): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.customs));
    } catch {
      // Private browsing or quota fallback; the session library remains valid.
    }
  }
}
