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

export function loadFrozenV1Params(): ExpertParams {
  if (fs.existsSync(FROZEN_V1_PATH)) {
    const raw = JSON.parse(fs.readFileSync(FROZEN_V1_PATH, 'utf8')) as Record<string, unknown>;
    const isWrapped =
      typeof raw === 'object' &&
      raw !== null &&
      'params' in raw &&
      typeof raw.params === 'object' &&
      raw.params !== null;
    return validateAndClampExpertParams(
      (isWrapped ? raw.params : raw) as Partial<ExpertParams>
    );
  }
  return cloneExpertParams(DEFAULT_EXPERT_PARAMS);
}

export function buildFrozenV1Spec(): SerializablePolicySpec {
  return {
    kind: 'expert',
    id: 'expert_v1_frozen',
    version: FROZEN_V1_VERSION,
    params: loadFrozenV1Params(),
  };
}
