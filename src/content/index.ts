export * from './types';
export * from './curriculumRegistry';
export * from './glossary';
export * from './placementDiagnostic';

import { M1_MODULES_PART1 } from './m1ModulesPart1';
import { M1_MODULES_PART2 } from './m1ModulesPart2';
import { M2_MODULES_PART1 } from './m2ModulesPart1';
import { M2_MODULES_PART2 } from './m2ModulesPart2';
import type { CanonicalModuleId, ShippedModuleContent } from './types';

export const SHIPPED_M1_MODULES: readonly ShippedModuleContent[] = [
  ...M1_MODULES_PART1,
  ...M1_MODULES_PART2,
];

export const SHIPPED_M2_MODULES: readonly ShippedModuleContent[] = [
  ...M2_MODULES_PART1,
  ...M2_MODULES_PART2,
];

export const ALL_SHIPPED_MODULES: readonly ShippedModuleContent[] = [
  ...SHIPPED_M1_MODULES,
  ...SHIPPED_M2_MODULES,
];

export const SHIPPED_MODULE_BY_ID: Partial<Record<CanonicalModuleId, ShippedModuleContent>> =
  Object.fromEntries(ALL_SHIPPED_MODULES.map((m) => [m.moduleId, m]));
