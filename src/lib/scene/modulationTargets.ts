import type { Modifier } from '../geometry/modifiers';
import type {
  ModulatorProperty,
  ModulatorPropertyUnit,
  ModulatorTargetKind
} from './AnimationModulators';

/** One selectable scalar input on an object, modifier, or shape key. */
export interface ModulatorPropertyOption {
  readonly value: ModulatorProperty;
  readonly label: string;
  readonly unit: ModulatorPropertyUnit;
}

/** One fully qualified geometry target for a modulator. */
export interface ModulatorTargetSummary {
  readonly kind: ModulatorTargetKind;
  readonly targetId: string;
  readonly targetItemId: string;
  readonly label: string;
  readonly properties: readonly ModulatorPropertyOption[];
}

/** Basic object transform properties. */
export const OBJECT_MODULATOR_PROPERTIES: readonly ModulatorPropertyOption[] = [
  { value: 'position', label: 'Position', unit: 'length' },
  { value: 'rotation', label: 'Rotation', unit: 'angle' },
  { value: 'scale', label: 'Scale', unit: 'scale' }
];

/** Camera transform and lens properties. */
export const CAMERA_MODULATOR_PROPERTIES: readonly ModulatorPropertyOption[] = [
  { value: 'position', label: 'Position', unit: 'length' },
  { value: 'fov', label: 'Field of view', unit: 'angle' }
];

/** Light transform and intensity properties. */
export const LIGHT_MODULATOR_PROPERTIES: readonly ModulatorPropertyOption[] = [
  { value: 'position', label: 'Position', unit: 'length' },
  { value: 'intensity', label: 'Intensity', unit: 'plain' }
];

/** Shape-key weight input. */
export const SHAPE_KEY_MODULATOR_PROPERTIES: readonly ModulatorPropertyOption[] = [
  { value: 'weight', label: 'Weight', unit: 'weight' }
];

/**
 * Modulatable scalar fields for one modifier instance.
 *
 * Only fields that remain continuous and meaningful per frame are exposed.
 * Discrete topology switches and noise seeds are intentionally omitted.
 */
export function modifierModulationFields(
  modifier: Modifier
): readonly ModulatorPropertyOption[] {
  switch (modifier.type) {
    case 'noise-displace':
      return [
        { value: 'strength', label: 'Strength', unit: 'length' },
        { value: 'frequency', label: 'Frequency', unit: 'frequency' },
        { value: 'evolution', label: 'Evolution', unit: 'cycles' }
      ];
    case 'deform':
      return modifier.mode === 'taper'
        ? [{ value: 'amount', label: 'End scale', unit: 'scale' }]
        : [{ value: 'amount', label: 'Angle', unit: 'angle' }];
    case 'solidify':
      return [{ value: 'thickness', label: 'Thickness', unit: 'length' }];
    case 'outline':
      return modifier.units === 'world'
        ? [{ value: 'thickness', label: 'Thickness', unit: 'length' }]
        : [{ value: 'thickness', label: 'Thickness (px)', unit: 'plain' }];
    case 'wave':
      return [
        { value: 'amplitude', label: 'Amplitude', unit: 'length' },
        { value: 'wavelength', label: 'Wavelength', unit: 'length' },
        { value: 'speed', label: 'Speed', unit: 'frequency' },
        { value: 'phase', label: 'Phase', unit: 'cycles' },
        { value: 'falloff', label: 'Root falloff', unit: 'weight' }
      ];
    default:
      return [];
  }
}
