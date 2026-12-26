import fs from 'node:fs';
import path from 'node:path';
import {
  cloneExpertParams,
  DEFAULT_EXPERT_PARAMS,
  validateAndClampExpertParams,
  type ExpertParams,
} from '../../src/ai/expertParams';
import type { SerializablePolicySpec } from './parallelBench';

export const FROZEN_V1_VERSION = 'expert-v1.0.0';
export const FROZEN_V1_PATH = path.resolve(
  process.cwd(),
  'ai-tuning',
  'hall_of_fame',
  `${FROZEN_V1_VERSION}.json`
);

const V1_0_5_LEGACY_DEFAULTS: Partial<ExpertParams> = {
  sizingAwareBetTracking: false,
  multiwayPostflopV2: false,
};

const V1_0_4_LEGACY_DEFAULTS: Partial<ExpertParams> = {
  nativeMultiwayPostflop: false,
  ...V1_0_5_LEGACY_DEFAULTS,
};

const V1_0_3_LEGACY_DEFAULTS: Partial<ExpertParams> = {
  dynamicTableSize: false,
  shortStackPreflopEngine: false,
  ...V1_0_4_LEGACY_DEFAULTS,
};

const V1_0_2_LEGACY_DEFAULTS: Partial<ExpertParams> = {
  stratifiedFlopContinuing: false,
  stratifiedTurnContinuing: false,
  flopRaiseCallEqrPenalty: 0,
  turnCounterRaiseRisk: 0,
  realisticSmallBetFoldCap: false,
  ...V1_0_3_LEGACY_DEFAULTS,
};

export const FROZEN_V1_LEGACY_DEFAULTS: Partial<ExpertParams> = {
  stratifiedRangeEv: false,
  massCalibratedBluffs: false,
  postflopBluffScale: 1,
  riverBluffScale: 1,
  passiveLineBluffScale: 1,
  riverSolveFromPreBetRoot: false,
  turnSolveFromPreBetRoot: false,
  turnUsePureDcfr: false,
  sixMaxRangeTracking: false,
  ...V1_0_2_LEGACY_DEFAULTS,
};

export const LEGACY_VERSION_DEFAULTS: Readonly<Record<string, Partial<ExpertParams>>> = {
  [FROZEN_V1_VERSION]: FROZEN_V1_LEGACY_DEFAULTS,
  'expert-v1.0.1': {
    sixMaxRangeTracking: false,
    ...V1_0_2_LEGACY_DEFAULTS,
  },
  'expert-v1.0.2': {
    ...V1_0_2_LEGACY_DEFAULTS,
  },
  'expert-v1.0.3': {
    ...V1_0_3_LEGACY_DEFAULTS,
  },
  'expert-v1.0.4': {
    ...V1_0_4_LEGACY_DEFAULTS,
  },
  'expert-v1.0.5': {
    ...V1_0_5_LEGACY_DEFAULTS,
  },
};

export function applyLegacyVersionDefaults(
  version: string | undefined,
  rawParams: Partial<ExpertParams>
): ExpertParams {
  const legacyDefaults = version ? LEGACY_VERSION_DEFAULTS[version] : undefined;
  return validateAndClampExpertParams(
    legacyDefaults ? { ...legacyDefaults, ...rawParams } : rawParams
  );
}

export function loadFrozenV1Params(): ExpertParams {
  if (fs.existsSync(FROZEN_V1_PATH)) {
    const raw = JSON.parse(fs.readFileSync(FROZEN_V1_PATH, 'utf8')) as Record<string, unknown>;
    const isWrapped =
      typeof raw === 'object' &&
      raw !== null &&
      'params' in raw &&
      typeof raw.params === 'object' &&
      raw.params !== null;
    const rawParams = (isWrapped ? raw.params : raw) as Partial<ExpertParams>;
    return validateAndClampExpertParams({
      ...FROZEN_V1_LEGACY_DEFAULTS,
      ...rawParams,
    });
  }
  return validateAndClampExpertParams({
    ...cloneExpertParams(DEFAULT_EXPERT_PARAMS),
    ...FROZEN_V1_LEGACY_DEFAULTS,
  });
}

export function buildFrozenV1Spec(): SerializablePolicySpec {
  return {
    kind: 'expert',
    id: 'expert_v1_frozen',
    version: FROZEN_V1_VERSION,
    params: loadFrozenV1Params(),
  };
}
