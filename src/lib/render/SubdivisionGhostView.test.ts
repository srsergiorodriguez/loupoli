import { describe, expect, it } from 'vitest';
import { createCubeMesh } from '../geometry/primitives';
import { SubdivisionGhostView } from './SubdivisionGhostView';

describe('SubdivisionGhostView', () => {
  it('adds a muted shaded companion only when generated copies are shown', () => {
    const wire = new SubdivisionGhostView(createCubeMesh(1), 1, false);
    const companion = new SubdivisionGhostView(createCubeMesh(1), 1, true);
    expect(wire.group.children.map((child) => child.name)).not.toContain(
      'loupoli-subdivision-ghost-surface'
    );
    expect(companion.group.children.map((child) => child.name)).toContain(
      'loupoli-subdivision-ghost-surface'
    );
    wire.dispose();
    companion.dispose();
  });
});
