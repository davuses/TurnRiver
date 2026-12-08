import type { CanonicalModuleId, ShippedModuleContent } from './types';

type ChunkLoader = () => Promise<readonly ShippedModuleContent[]>;

const MODULE_CACHE = new Map<CanonicalModuleId, ShippedModuleContent>();
const INFLIGHT_CACHE = new Map<CanonicalModuleId, Promise<ShippedModuleContent>>();

const CHUNK_LOADERS: Record<CanonicalModuleId, ChunkLoader> = {
  'R01-intro': () => import('./m1ModulesPart1').then((m) => m.M1_MODULES_PART1),
  F01: () => import('./m1ModulesPart1').then((m) => m.M1_MODULES_PART1),
  F02: () => import('./m1ModulesPart1').then((m) => m.M1_MODULES_PART1),
  F03: () => import('./m1ModulesPart1').then((m) => m.M1_MODULES_PART1),

  F04: () => import('./m1ModulesPart2').then((m) => m.M1_MODULES_PART2),
  F05: () => import('./m1ModulesPart2').then((m) => m.M1_MODULES_PART2),
  F06: () => import('./m1ModulesPart2').then((m) => m.M1_MODULES_PART2),

  F07: () => import('./m2ModulesPart1').then((m) => m.M2_MODULES_PART1),
  M01: () => import('./m2ModulesPart1').then((m) => m.M2_MODULES_PART1),
  M02: () => import('./m2ModulesPart1').then((m) => m.M2_MODULES_PART1),
  M03: () => import('./m2ModulesPart1').then((m) => m.M2_MODULES_PART1),

  M04: () => import('./m2ModulesPart2').then((m) => m.M2_MODULES_PART2),
  M05: () => import('./m2ModulesPart2').then((m) => m.M2_MODULES_PART2),
  S01: () => import('./m2ModulesPart2').then((m) => m.M2_MODULES_PART2),

  F08: () => import('./m3FoundationsMath').then((m) => m.M3_FOUNDATIONS_MATH_MODULES),
  M06: () => import('./m3FoundationsMath').then((m) => m.M3_FOUNDATIONS_MATH_MODULES),
  M07: () => import('./m3FoundationsMath').then((m) => m.M3_FOUNDATIONS_MATH_MODULES),

  S02: () => import('./m3StrategyPart1').then((m) => m.M3_STRATEGY_PART1_MODULES),
  S03: () => import('./m3StrategyPart1').then((m) => m.M3_STRATEGY_PART1_MODULES),
  S04: () => import('./m3StrategyPart1').then((m) => m.M3_STRATEGY_PART1_MODULES),
  S05: () => import('./m3StrategyPart1').then((m) => m.M3_STRATEGY_PART1_MODULES),
  S06: () => import('./m3StrategyPart1').then((m) => m.M3_STRATEGY_PART1_MODULES),

  S07: () => import('./m3StrategyPart2').then((m) => m.M3_STRATEGY_PART2_MODULES),
  S08: () => import('./m3StrategyPart2').then((m) => m.M3_STRATEGY_PART2_MODULES),
  S09: () => import('./m3StrategyPart2').then((m) => m.M3_STRATEGY_PART2_MODULES),
  S10: () => import('./m3StrategyPart2').then((m) => m.M3_STRATEGY_PART2_MODULES),

  S11: () => import('./m3StrategyCapstoneRisk').then((m) => m.M3_STRATEGY_CAPSTONE_RISK_MODULES),
  S12: () => import('./m3StrategyCapstoneRisk').then((m) => m.M3_STRATEGY_CAPSTONE_RISK_MODULES),
  R01: () => import('./m3StrategyCapstoneRisk').then((m) => m.M3_STRATEGY_CAPSTONE_RISK_MODULES),

  A01: () => import('./m4Electives').then((m) => m.M4_ELECTIVE_MODULES),
  A02: () => import('./m4Electives').then((m) => m.M4_ELECTIVE_MODULES),
  A03: () => import('./m4Electives').then((m) => m.M4_ELECTIVE_MODULES),
};

export function getCachedModuleContent(moduleId: CanonicalModuleId): ShippedModuleContent | null {
  return MODULE_CACHE.get(moduleId) ?? null;
}

export async function loadModuleContent(
  moduleId: CanonicalModuleId
): Promise<ShippedModuleContent> {
  const cached = MODULE_CACHE.get(moduleId);
  if (cached) return cached;

  const existingPromise = INFLIGHT_CACHE.get(moduleId);
  if (existingPromise) return existingPromise;

  const promise = CHUNK_LOADERS[moduleId]()
    .then((modules) => {
      for (const mod of modules) {
        MODULE_CACHE.set(mod.moduleId, mod);
      }
      const found = MODULE_CACHE.get(moduleId);
      if (!found) {
        throw new Error(`Module content not found for ${moduleId}`);
      }
      return found;
    })
    .finally(() => {
      INFLIGHT_CACHE.delete(moduleId);
    });

  INFLIGHT_CACHE.set(moduleId, promise);
  return promise;
}
