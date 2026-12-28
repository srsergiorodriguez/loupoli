declare module 'three/examples/jsm/loaders/GLTFLoader.js' {
  import type { AnimationClip, Group } from 'three';

  export class GLTFLoader {
    parseAsync(
      data: ArrayBuffer,
      path: string
    ): Promise<{ scene: Group; animations: AnimationClip[] }>;
  }
}

declare module 'three/examples/jsm/exporters/GLTFExporter.js' {
  import type { AnimationClip, Object3D } from 'three';

  export class GLTFExporter {
    parseAsync(
      input: Object3D,
      options: {
        binary: boolean;
        trs?: boolean;
        animations?: AnimationClip[];
      }
    ): Promise<ArrayBuffer>;
  }
}

declare module 'three/examples/jsm/lines/LineGeometry.js' {
  import type { BufferGeometry } from 'three';

  export class LineGeometry extends BufferGeometry {
    setPositions(array: readonly number[]): this;
  }
}

declare module 'three/examples/jsm/lines/LineMaterial.js' {
  import type { ShaderMaterial, Vector2 } from 'three';

  export class LineMaterial extends ShaderMaterial {
    constructor(parameters?: Record<string, unknown>);
    linewidth: number;
    resolution: Vector2;
  }
}

declare module 'three/examples/jsm/lines/Line2.js' {
  import type { Object3D } from 'three';
  import type { LineGeometry } from './LineGeometry.js';
  import type { LineMaterial } from './LineMaterial.js';

  export class Line2 extends Object3D {
    constructor(geometry?: LineGeometry, material?: LineMaterial);
    computeLineDistances(): this;
  }
}
