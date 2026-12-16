import { createBaselinePolicy } from '../src/ai/baselinePolicy';
import { runHeadlessBenchmark, type BenchmarkMode, type BenchmarkReport } from '../src/ai/benchmark';
import { getPolicyForDifficulty } from '../src/ai/policyRouter';
import { ensureSolverAssetsLoaded } from '../src/ai/solverAssets';
import { normalizeAiDifficulty, type BotPolicy } from '../src/ai/types';

function resolvePolicyByName(name: string): BotPolicy {
  if (name === 'baseline_relaxed') return createBaselinePolicy('relaxed');
  if (name === 'baseline_balanced' || name === 'baseline') {
    return createBaselinePolicy('balanced');
  }
  if (name === 'baseline_pro') return createBaselinePolicy('sharp');
  return getPolicyForDifficulty(normalizeAiDifficulty(name));
}

function parseArg(flag: string, fallback: string): string {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

function formatReport(r: BenchmarkReport): string {
  const lines = [
    `\n=== [${r.mode}] ${r.candidateId} (${r.candidateVersion}) vs ${r.opponentId} (${r.opponentVersion}) ===`,
    `  Seed: ${r.seed} | Sets: ${r.dealSets} | Hands: ${r.totalHands}${
      r.totalTournaments ? ` | Tournaments: ${r.totalTournaments}` : ''
    } | Elapsed: ${r.elapsedMs}ms`,
  ];
  if (r.mode === 'cup_3seat') {
    lines.push(
      `  Cup Win Rate: ${r.cupWinRatePct?.toFixed(2)}% ± ${r.cupWinRateCi95Pct?.toFixed(
        2
      )}% (fair=33.33%) | Avg Place: ${r.avgFinishPlace?.toFixed(2)} | Beats Opponent: ${
        r.statisticallyBeatsOpponent ? 'YES' : 'NO'
      }`
    );
  } else {
    lines.push(
      `  Result: ${r.bbPer100 >= 0 ? '+' : ''}${r.bbPer100.toFixed(
        2
      )} ± ${r.ci95HalfWidthBbPer100.toFixed(2)} BB/100 (95% CI) | Statistically Beats: ${
        r.statisticallyBeatsOpponent ? 'YES' : 'NO'
      }`
    );
  }
  lines.push(
    `  Integrity: Decisions=${r.candidateDecisions} | Illegal=${r.illegalActionCount} (${(
      r.illegalActionRate * 100
    ).toFixed(3)}%) | ChipFailures=${r.chipConservationFailures} | Fallback=${
      r.fallbackCount
    } (${(r.fallbackRate * 100).toFixed(2)}%)`
  );
  lines.push(
    `  Latency: mean=${r.latencyMeanMs.toFixed(3)}ms | p50=${r.latencyP50Ms.toFixed(
      3
    )}ms | p95=${r.latencyP95Ms.toFixed(3)}ms`
  );
  lines.push(`  Provenance: ${JSON.stringify(r.provenanceCounts)}`);
  return lines.join('\n');
}

const candidateArg = parseArg('--candidate', 'baseline_balanced');
const opponentArg = parseArg('--opponent', 'baseline_balanced');
const modeArg = parseArg('--mode', 'all');
const seedArg = parseArg('--seed', 'turnriver-v3-bench-2026');
const huSets = Number(parseArg('--hu-sets', '150'));
const sixmaxSets = Number(parseArg('--sixmax-sets', '50'));
const cupSets = Number(parseArg('--cup-sets', '20'));
const jsonOut = process.argv.includes('--json');

async function runCli() {
  await ensureSolverAssetsLoaded();
  const candidate = resolvePolicyByName(candidateArg);
  const opponent = resolvePolicyByName(opponentArg);

  const modes: BenchmarkMode[] =
    modeArg === 'all'
      ? ['hu_100bb', 'sixmax_100bb', 'cup_3seat']
      : [modeArg as BenchmarkMode];

  const reports: BenchmarkReport[] = [];
  for (const mode of modes) {
    const dealSets =
      mode === 'hu_100bb' ? huSets : mode === 'sixmax_100bb' ? sixmaxSets : cupSets;
    const report = runHeadlessBenchmark({
      mode,
      candidate,
      opponent,
      dealSets,
      seed: `${seedArg}:${mode}`,
    });
    reports.push(report);
    if (!jsonOut) {
      console.log(formatReport(report));
    }
  }

  if (jsonOut) {
    console.log(JSON.stringify(reports, null, 2));
  }
}

runCli();
