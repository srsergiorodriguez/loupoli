import { describe, expect, it } from 'vitest';
import { pickUvGizmoHandle, uvGizmoLayout } from './uvGizmo';

const projection = {
  scale: 300,
  offsetX: 50,
  offsetY: 40,
  width: 400,
  height: 400
};

describe('UV gizmo', () => {
  it('lays out U, V, pivot, and rotation handles', () => {
    const layout = uvGizmoLayout([0.5, 0.5], projection);
    expect(layout.pivot).toEqual({ x: 200, y: 210 });
    expect(layout.u.x).toBeGreaterThan(layout.pivot.x);
    expect(layout.v.y).toBeLessThan(layout.pivot.y);
    expect(layout.rotate.x).toBeGreaterThan(layout.pivot.x);
  });

  it('picks axis, center, and rotation handles', () => {
    const layout = uvGizmoLayout([0.5, 0.5], projection);
    expect(pickUvGizmoHandle(layout, 'move', layout.u.x, layout.u.y)).toBe('u');
    expect(pickUvGizmoHandle(layout, 'scale', layout.v.x, layout.v.y)).toBe('v');
    expect(pickUvGizmoHandle(layout, 'move', layout.pivot.x, layout.pivot.y)).toBe(
      'view'
    );
    expect(
      pickUvGizmoHandle(
        layout,
        'scale',
        layout.pivot.x + layout.uniformRadius,
        layout.pivot.y
      )
    ).toBe('view');
    expect(
      pickUvGizmoHandle(layout, 'rotate', layout.rotate.x, layout.rotate.y)
    ).toBe('rotate');
  });

  it('does not pick a move handle for a point outside the hit radius', () => {
    const layout = uvGizmoLayout([0.5, 0.5], projection);
    expect(
      pickUvGizmoHandle(layout, 'move', layout.pivot.x + 100, layout.pivot.y + 100)
    ).toBeNull();
  });
});
