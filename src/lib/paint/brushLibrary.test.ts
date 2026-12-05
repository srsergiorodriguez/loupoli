import { describe, expect, it } from 'vitest';
import { BrushLibrary, type BrushStorage } from './brushLibrary';

function memoryStorage(): BrushStorage & { value: string | null } {
  const storage = {
    value: null as string | null,
    getItem(): string | null {
      return storage.value;
    },
    setItem(_key: string, value: string): void {
      storage.value = value;
    }
  };
  return storage;
}

const character = {
  hardness: 0.5,
  smoothing: 0.1,
  spacing: 0.2,
  noise: 0.1,
  pressureCurve: 1,
  pressureMin: 0.3,
  pressureOpacity: false,
  tiltEnabled: true,
  taperIn: 4
};

describe('BrushLibrary', () => {
  it('keeps built-ins immutable and persists custom brushes', () => {
    const storage = memoryStorage();
    const library = new BrushLibrary(storage);
    expect(library.list().length).toBeGreaterThan(0);
    expect(() => library.saveCustom('ink', 'Changed', character)).toThrow();
    const saved = library.saveCustom(null, 'My brush', character);
    expect(saved.builtIn).toBe(false);
    const restored = new BrushLibrary(storage);
    expect(restored.get(saved.id)?.name).toBe('My brush');
  });

  it('updates and deletes custom brushes', () => {
    const library = new BrushLibrary(memoryStorage());
    const saved = library.saveCustom(null, 'First', character);
    const updated = library.saveCustom(saved.id, 'Second', {
      ...character,
      hardness: 1
    });
    expect(updated.id).toBe(saved.id);
    expect(updated.hardness).toBe(1);
    expect(library.removeCustom(saved.id)).toBe(true);
    expect(library.get(saved.id)).toBeNull();
  });

  it('clamps out-of-range values and rejects updates to built-ins', () => {
    const library = new BrushLibrary(memoryStorage());
    const saved = library.saveCustom(null, '  Clamped  ', {
      ...character,
      hardness: 4,
      smoothing: -1,
      spacing: 9,
      taperIn: 999
    });
    expect(saved.name).toBe('Clamped');
    expect(saved.hardness).toBe(1);
    expect(saved.smoothing).toBe(0);
    expect(saved.spacing).toBe(2);
    expect(saved.taperIn).toBe(256);
  });

  it('ignores malformed persisted entries', () => {
    const storage = memoryStorage();
    storage.value = JSON.stringify([
      null,
      { id: 'ink', name: 'Impostor' },
      { id: 'brush-custom-ok', name: 'Valid', ...character }
    ]);
    const library = new BrushLibrary(storage);
    expect(library.get('ink')?.builtIn).toBe(true);
    expect(library.get('brush-custom-ok')?.name).toBe('Valid');
  });
});
