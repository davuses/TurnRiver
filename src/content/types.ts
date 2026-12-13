import type { CardCode } from '../domain';

export type LocaleText = {
  en: string;
  'zh-CN': string;
};

export type CanonicalModuleId =
  | 'R01-intro'
  | 'F01'
  | 'F02'
  | 'F03'
  | 'F04'
  | 'F05'
  | 'F06'
  | 'F07'
  | 'F08'
  | 'M01'
  | 'M02'
  | 'M03'
  | 'M04'
  | 'M05'
  | 'M06'
  | 'M07'
  | 'S01'
  | 'S02'
  | 'S03'
  | 'S04'
  | 'S05'
  | 'S06'
  | 'S07'
  | 'S08'
  | 'S09'
  | 'S10'
  | 'S11'
  | 'S12'
  | 'R01'
  | 'A01'
  | 'A02'
  | 'A03';

export type MilestoneId = 'M1' | 'M2' | 'M3' | 'M4';
export type TrackId = 'onboarding' | 'foundations' | 'math' | 'strategy' | 'risk' | 'electives';
export type ProvenanceTag = 'deterministic_rule' | 'illustrative' | 'licensed_model_output';
export type ReviewStatus = 'draft' | 'author_verified' | 'externally_reviewed';
export type AssessmentKind = 'exact' | 'rubric' | 'mixed';

export interface CurriculumRegistryEntry {
  id: CanonicalModuleId;
  version: string;
  milestone: MilestoneId;
  track: TrackId;
  title: LocaleText;
  summary: LocaleText;
  prerequisites: CanonicalModuleId[];
  assessmentKind: AssessmentKind;
  shipped: boolean;
  optional?: boolean;
  bypassableByPlacement: boolean;
  provenanceTag: ProvenanceTag;
  reviewStatus: ReviewStatus;
  sources: string[];
  license: string;
  updatedAt: string;
}

export interface ModuleObjective {
  id: string;
  label: LocaleText;
}

export interface WorkedExample {
  id: string;
  title: LocaleText;
  setup: LocaleText;
  cards?: {
    hero?: string[];
    villain?: string[];
    board?: string[];
  };
  walkthrough: LocaleText[];
  takeaway: LocaleText;
}

export interface PredictionPrompt {
  id: string;
  prompt: LocaleText;
  options: Array<{ id: string; label: LocaleText }>;
  correctOptionId: string;
  revealExplanation: LocaleText;
}

export interface ExactChoiceOption {
  id: string;
  label: LocaleText;
}

export interface ExactAssessmentItem {
  kind: 'exact';
  itemId: string;
  moduleId: CanonicalModuleId;
  objectiveIds: string[];
  fixtureId: string;
  prompt: LocaleText;
  cards?: {
    hero?: string[];
    villain?: string[];
    board?: string[];
  };
  /** Optional hint shown only when learner explicitly requests it (hinted attempts don't count for mastery). */
  hint: LocaleText;
  inputType: 'choice' | 'best5_compare';
  options: ExactChoiceOption[];
  expectedOptionId: string;
  /** Optional card codes for programmatic oracle verification in TST-12 */
  oracleCheck?: {
    type: 'compare_two_hands';
    hero: [string, string];
    villain: [string, string];
    board: [string, string, string, string, string];
    expectedWinner: 'hero' | 'villain' | 'split';
  };
  criticalTags: string[];
  /** Error-specific corrective feedback keyed by wrong optionId (plus 'default') */
  feedbackByError: Record<string, LocaleText>;
  correctFeedback: LocaleText;
  /** If true, reserved for fresh re-testing after a critical-error remediation */
  isRemediationPool?: boolean;
}

export interface RubricReasoningOption {
  id: string;
  label: LocaleText;
  isCoreCriterion: boolean;
  isDisqualifyingMisconception?: boolean;
}

export interface RubricAssessmentItem {
  kind: 'rubric';
  itemId: string;
  moduleId: CanonicalModuleId;
  objectiveIds: string[];
  scenarioId: string;
  prompt: LocaleText;
  cards?: {
    hero?: string[];
    villain?: string[];
    board?: string[];
  };
  assumptions: LocaleText[];
  actionOptions: ExactChoiceOption[];
  /** Multiple equally supported lines receive full credit (SPEC_V2 REQ-ASSESS-01). */
  acceptedAlternatives: string[];
  reasoningOptions: RubricReasoningOption[];
  /** IDs of reasoningOptions that satisfy core reasoning criteria. */
  requiredReasoningIds: string[];
  /** IDs of reasoningOptions representing disqualifying misconceptions. */
  disqualifyingMisconceptionIds: string[];
  counterfactualVariantId?: string;
  reviewStatus: ReviewStatus;
  hint: LocaleText;
  feedbackByAction: Record<string, LocaleText>;
  reasoningFeedback: LocaleText;
}

export interface ShippedModuleContent {
  moduleId: CanonicalModuleId;
  version: string;
  objectives: ModuleObjective[];
  assumptions: LocaleText[];
  failureModes: LocaleText[];
  explanation: LocaleText[];
  workedExample: WorkedExample;
  predictionPrompt: PredictionPrompt;
  widgetKind:
    | 'outcome_contrast'
    | 'deck_explorer'
    | 'comparator_lab'
    | 'guided_table'
    | 'sidepot_slicer'
    | 'outs_lab'
    | 'pot_odds_workbench'
    | 'hand_replayer'
    | 'range_painter'
    | 'contrast_trainer'
    | 'archetype_hud';
  widgetPresetId?: string;
  assessmentItems: ExactAssessmentItem[];
  remediationItems: ExactAssessmentItem[];
  rubricItems?: RubricAssessmentItem[];
}

export interface PlacementQuestion {
  id: string;
  targetModuleId: CanonicalModuleId;
  prompt: LocaleText;
  cards?: {
    hero?: string[];
    villain?: string[];
    board?: string[];
  };
  options: ExactChoiceOption[];
  expectedOptionId: string;
  explanation: LocaleText;
}

export interface GlossaryEntry {
  id: string;
  term: LocaleText;
  category: 'core_m1' | 'core_m2' | 'core_m3' | 'reference_advanced';
  moduleIds: CanonicalModuleId[];
  definition: LocaleText;
  example?: LocaleText;
  caveat?: LocaleText;
}

export type ValidatedCardRef = {
  raw: string;
  code: CardCode;
};
