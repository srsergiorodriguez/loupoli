import type { EditorRuntime } from './lib/editor/EditorRuntime';
import type { EditorSession } from './lib/editor/EditorSession.svelte';
import type {
  PrimitiveKind,
  PrimitiveParameters,
  primitiveCatalog
} from './lib/geometry/primitives';
import type { SceneRecipeApplication } from './lib/io/sceneRecipe';

declare global {
  interface Window {
    /** Development-only handle for interaction/render diagnostics. */
    __LOUPOLI_DEBUG__?: {
      runtime: EditorRuntime;
      session: EditorSession;
    };
    /** Development-only stable automation surface for scripts and recipes. */
    __LOUPOLI_AUTOMATION__?: {
      readonly version: 1;
      readonly primitives: () => ReturnType<typeof primitiveCatalog>;
      readonly createPrimitive: (
        kind: PrimitiveKind,
        parameters?: PrimitiveParameters
      ) => { id: string; name: string } | null;
      readonly applyRecipe: (
        recipe: unknown
      ) =>
        | SceneRecipeApplication
        | null
        | Promise<SceneRecipeApplication | null>;
      readonly scene: () => {
        readonly projectName: string;
        readonly activeNodeId: string | null;
        readonly selectedNodeIds: readonly string[];
        readonly nodes: readonly {
          readonly id: string;
          readonly name: string;
          readonly primitive: PrimitiveKind;
          readonly visible: boolean;
        }[];
      };
    };
  }
}

export {};
