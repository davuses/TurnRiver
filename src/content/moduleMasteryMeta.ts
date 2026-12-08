import type { CanonicalModuleId } from './types';

export interface ModuleMasteryDescriptor {
  moduleId: CanonicalModuleId;
  objectiveIds: readonly string[];
  exactItemIds: readonly string[];
  rubricItemIds: readonly string[];
  counterfactualRubricItemIds: readonly string[];
}

export const MODULE_MASTERY_META: Readonly<Record<CanonicalModuleId, ModuleMasteryDescriptor>> = {
  "R01-intro": {
    "moduleId": "R01-intro",
    "objectiveIds": [
      "R01-intro.play-chips",
      "R01-intro.outcome-bias",
      "R01-intro.baseline-scope"
    ],
    "exactItemIds": [
      "r01i-q1",
      "r01i-q2",
      "r01i-q3",
      "r01i-q4",
      "r01i-q5",
      "r01i-q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "F01": {
    "moduleId": "F01",
    "objectiveIds": [
      "F01.deck-structure",
      "F01.private-vs-public",
      "F01.winning-paths"
    ],
    "exactItemIds": [
      "f01-q1",
      "f01-q2",
      "f01-q3",
      "f01-q4",
      "f01-q5",
      "f01-q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "F02": {
    "moduleId": "F02",
    "objectiveIds": [
      "F02.nine-categories",
      "F02.straight-boundaries",
      "F02.tie-breakers"
    ],
    "exactItemIds": [
      "f02-q1",
      "f02-q2",
      "f02-q3",
      "f02-q4",
      "f02-q5",
      "f02-q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "F03": {
    "moduleId": "F03",
    "objectiveIds": [
      "F03.zero-one-two",
      "F03.kickers-and-fifth",
      "F03.counterfeit-and-board"
    ],
    "exactItemIds": [
      "f03-q1",
      "f03-q2",
      "f03-q3",
      "f03-q4",
      "f03-q5",
      "f03-q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "F04": {
    "moduleId": "F04",
    "objectiveIds": [
      "F04.sixmax-seats",
      "F04.action-order",
      "F04.headsup-exception"
    ],
    "exactItemIds": [
      "f04-q1",
      "f04-q2",
      "f04-q3",
      "f04-q4",
      "f04-q5",
      "f04-q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "F05": {
    "moduleId": "F05",
    "objectiveIds": [
      "F05.street-sequence",
      "F05.street-closure",
      "F05.early-termination"
    ],
    "exactItemIds": [
      "f05-q1",
      "f05-q2",
      "f05-q3",
      "f05-q4",
      "f05-q5",
      "f05-q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "F06": {
    "moduleId": "F06",
    "objectiveIds": [
      "F06.check-vs-call",
      "F06.raise-to-and-min",
      "F06.short-bb-and-freefold"
    ],
    "exactItemIds": [
      "f06-q1",
      "f06-q2",
      "f06-q3",
      "f06-q4",
      "f06-q5",
      "f06-q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "F07": {
    "moduleId": "F07",
    "objectiveIds": [
      "F07-O1",
      "F07-O2",
      "F07-O3"
    ],
    "exactItemIds": [
      "F07-Q1",
      "F07-Q2",
      "F07-Q3",
      "F07-Q4",
      "F07-Q5",
      "F07-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "M01": {
    "moduleId": "M01",
    "objectiveIds": [
      "M01-O1",
      "M01-O2",
      "M01-O3"
    ],
    "exactItemIds": [
      "M01-Q1",
      "M01-Q2",
      "M01-Q3",
      "M01-Q4",
      "M01-Q5",
      "M01-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "M02": {
    "moduleId": "M02",
    "objectiveIds": [
      "M02-O1",
      "M02-O2"
    ],
    "exactItemIds": [
      "M02-Q1",
      "M02-Q2",
      "M02-Q3",
      "M02-Q4",
      "M02-Q5",
      "M02-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "M03": {
    "moduleId": "M03",
    "objectiveIds": [
      "M03-O1",
      "M03-O2"
    ],
    "exactItemIds": [
      "M03-Q1",
      "M03-Q2",
      "M03-Q3",
      "M03-Q4",
      "M03-Q5",
      "M03-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "M04": {
    "moduleId": "M04",
    "objectiveIds": [
      "M04-O1",
      "M04-O2"
    ],
    "exactItemIds": [
      "M04-Q1",
      "M04-Q2",
      "M04-Q3",
      "M04-Q4",
      "M04-Q5",
      "M04-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "M05": {
    "moduleId": "M05",
    "objectiveIds": [
      "M05-O1",
      "M05-O2"
    ],
    "exactItemIds": [
      "M05-Q1",
      "M05-Q2",
      "M05-Q3",
      "M05-Q4",
      "M05-Q5",
      "M05-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "S01": {
    "moduleId": "S01",
    "objectiveIds": [
      "S01-O1",
      "S01-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S01-RUB-1A",
      "S01-RUB-1B",
      "S01-RUB-2",
      "S01-RUB-3"
    ],
    "counterfactualRubricItemIds": [
      "S01-RUB-1A",
      "S01-RUB-1B"
    ]
  },
  "F08": {
    "moduleId": "F08",
    "objectiveIds": [
      "F08-O1",
      "F08-O2",
      "F08-O3"
    ],
    "exactItemIds": [
      "F08-Q1",
      "F08-Q2",
      "F08-Q3",
      "F08-Q4",
      "F08-Q5",
      "F08-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "M06": {
    "moduleId": "M06",
    "objectiveIds": [
      "M06-O1",
      "M06-O2",
      "M06-O3"
    ],
    "exactItemIds": [
      "M06-Q1",
      "M06-Q2",
      "M06-Q3",
      "M06-Q4",
      "M06-Q5",
      "M06-Q6"
    ],
    "rubricItemIds": [],
    "counterfactualRubricItemIds": []
  },
  "M07": {
    "moduleId": "M07",
    "objectiveIds": [
      "M07-O1",
      "M07-O2",
      "M07-O3"
    ],
    "exactItemIds": [
      "M07-Q1",
      "M07-Q2",
      "M07-Q3",
      "M07-Q4"
    ],
    "rubricItemIds": [
      "M07-RUB-1A",
      "M07-RUB-1B"
    ],
    "counterfactualRubricItemIds": [
      "M07-RUB-1A",
      "M07-RUB-1B"
    ]
  },
  "S02": {
    "moduleId": "S02",
    "objectiveIds": [
      "S02-O1",
      "S02-O2"
    ],
    "exactItemIds": [
      "S02-Q1",
      "S02-Q2",
      "S02-Q3",
      "S02-Q4"
    ],
    "rubricItemIds": [
      "S02-RUB-1A",
      "S02-RUB-1B"
    ],
    "counterfactualRubricItemIds": [
      "S02-RUB-1A",
      "S02-RUB-1B"
    ]
  },
  "S03": {
    "moduleId": "S03",
    "objectiveIds": [
      "S03-O1",
      "S03-O2",
      "S03-O3"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S03-RUB-1A",
      "S03-RUB-1B",
      "S03-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S03-RUB-1A",
      "S03-RUB-1B"
    ]
  },
  "S04": {
    "moduleId": "S04",
    "objectiveIds": [
      "S04-O1",
      "S04-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S04-RUB-1A",
      "S04-RUB-1B",
      "S04-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S04-RUB-1A",
      "S04-RUB-1B"
    ]
  },
  "S05": {
    "moduleId": "S05",
    "objectiveIds": [
      "S05-O1",
      "S05-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S05-RUB-1A",
      "S05-RUB-1B",
      "S05-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S05-RUB-1A",
      "S05-RUB-1B"
    ]
  },
  "S06": {
    "moduleId": "S06",
    "objectiveIds": [
      "S06-O1",
      "S06-O2"
    ],
    "exactItemIds": [
      "S06-Q1",
      "S06-Q2"
    ],
    "rubricItemIds": [
      "S06-RUB-1A",
      "S06-RUB-1B"
    ],
    "counterfactualRubricItemIds": [
      "S06-RUB-1A",
      "S06-RUB-1B"
    ]
  },
  "S07": {
    "moduleId": "S07",
    "objectiveIds": [
      "S07-O1",
      "S07-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S07-RUB-1A",
      "S07-RUB-1B",
      "S07-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S07-RUB-1A",
      "S07-RUB-1B"
    ]
  },
  "S08": {
    "moduleId": "S08",
    "objectiveIds": [
      "S08-O1",
      "S08-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S08-RUB-1A",
      "S08-RUB-1B",
      "S08-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S08-RUB-1A",
      "S08-RUB-1B"
    ]
  },
  "S09": {
    "moduleId": "S09",
    "objectiveIds": [
      "S09-O1",
      "S09-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S09-RUB-1A",
      "S09-RUB-1B",
      "S09-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S09-RUB-1A",
      "S09-RUB-1B"
    ]
  },
  "S10": {
    "moduleId": "S10",
    "objectiveIds": [
      "S10-O1",
      "S10-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S10-RUB-1A",
      "S10-RUB-1B",
      "S10-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S10-RUB-1A",
      "S10-RUB-1B"
    ]
  },
  "S11": {
    "moduleId": "S11",
    "objectiveIds": [
      "S11-O1",
      "S11-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S11-RUB-1A",
      "S11-RUB-1B",
      "S11-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "S11-RUB-1A",
      "S11-RUB-1B"
    ]
  },
  "S12": {
    "moduleId": "S12",
    "objectiveIds": [
      "S12-O1",
      "S12-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "S12-CAP-1A",
      "S12-CAP-1B",
      "S12-CAP-2"
    ],
    "counterfactualRubricItemIds": [
      "S12-CAP-1A",
      "S12-CAP-1B"
    ]
  },
  "R01": {
    "moduleId": "R01",
    "objectiveIds": [
      "R01-O1",
      "R01-O2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "R01-RUB-1A",
      "R01-RUB-1B",
      "R01-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "R01-RUB-1A",
      "R01-RUB-1B"
    ]
  },
  "A01": {
    "moduleId": "A01",
    "objectiveIds": [
      "A01-OBJ-1",
      "A01-OBJ-2"
    ],
    "exactItemIds": [
      "A01-EX-1",
      "A01-EX-2"
    ],
    "rubricItemIds": [
      "A01-RUB-1A",
      "A01-RUB-1B"
    ],
    "counterfactualRubricItemIds": [
      "A01-RUB-1A",
      "A01-RUB-1B"
    ]
  },
  "A02": {
    "moduleId": "A02",
    "objectiveIds": [
      "A02-OBJ-1",
      "A02-OBJ-2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "A02-RUB-1A",
      "A02-RUB-1B",
      "A02-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "A02-RUB-1A",
      "A02-RUB-1B"
    ]
  },
  "A03": {
    "moduleId": "A03",
    "objectiveIds": [
      "A03-OBJ-1",
      "A03-OBJ-2"
    ],
    "exactItemIds": [],
    "rubricItemIds": [
      "A03-RUB-1A",
      "A03-RUB-1B",
      "A03-RUB-2"
    ],
    "counterfactualRubricItemIds": [
      "A03-RUB-1A",
      "A03-RUB-1B"
    ]
  }
} as const;
