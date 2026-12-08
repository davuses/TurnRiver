export * from './types';
export * from './curriculumRegistry';
export * from './glossary';
export * from './placementDiagnostic';

import { M1_MODULES_PART1 } from './m1ModulesPart1';
import { M1_MODULES_PART2 } from './m1ModulesPart2';
import type { CanonicalModuleId, ShippedModuleContent } from './types';

export const SHIPPED_M1_MODULES: readonly ShippedModuleContent[] = [
  ...M1_MODULES_PART1,
  ...M1_MODULES_PART2,
];

export const SHIPPED_MODULE_BY_ID: Partial<Record<CanonicalModuleId, ShippedModuleContent>> =
  Object.fromEntries(SHIPPED_M1_MODULES.map((m) => [m.moduleId, m]));
