import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCards } from '../../poker/evaluator';
import type { WinnerSummarySpec } from '../../poker/tableEngine';
import { resolveTablePotDisplay, translateHandLabelPlain } from './potDisplay';

describe('table potDisplay (Main Pot / Side Pot showdown clarity)', () => {
  const board = parseCards(['7d', 'Tc', '5d', 'Qc', '4s']);
  const richardCards = parseCards(['Qd', '9h']) as [ReturnType<typeof parseCards>[0], ReturnType<typeof parseCards>[0]];
  const texCards = parseCards(['Kh', 'Th']) as [ReturnType<typeof parseCards>[0], ReturnType<typeof parseCards>[0]];
  const chloeCards = parseCards(['Kd', 'Jd']) as [ReturnType<typeof parseCards>[0], ReturnType<typeof parseCards>[0]];

  const bbToChips = (bb: number) => Math.max(0, Math.round(bb * 20));

  const sidePotSpec: WinnerSummarySpec = {
    type: 'showdown',
    winners: [
      { name: 'Richard', isHero: true, position: 'SB' },
      { name: 'Tex Torres', isHero: false, position: 'UTG' },
    ],
    potBb: 765,
    handLabel: 'Pair of Queens',
    isSplit: false,
    potBreakdowns: [
      {
        potIndex: 0,
        amountBb: 705, // 14,100 chips
        winners: [
          { seatIndex: 0, name: 'Richard', isHero: true, position: 'SB', payoutBb: 705 },
        ],
        handLabel: 'Pair of Queens',
        isSplit: false,
      },
      {
        potIndex: 1,
        amountBb: 60, // 1,200 chips
        winners: [
          { seatIndex: 1, name: 'Tex Torres', isHero: false, position: 'UTG', payoutBb: 60 },
        ],
        handLabel: 'Pair of Tens',
        isSplit: false,
      },
    ],
  };

  it('separates Main Pot and Side Pot totals, banners, and WIN payout badges in EN', () => {
    const result = resolveTablePotDisplay({
      phase: 'SHOWDOWN',
      seats: [
        { seatIndex: 0, name: 'Richard', totalInvestedBb: 235, folded: false, allIn: true, cards: richardCards, revealCards: true },
        { seatIndex: 1, name: 'Tex Torres', totalInvestedBb: 265, folded: false, allIn: false, cards: texCards, revealCards: true },
        { seatIndex: 2, name: 'Chloe Park', totalInvestedBb: 265, folded: false, allIn: false, cards: chloeCards, revealCards: true },
      ],
      board,
      potBb: 765,
      winnerSeatIndices: [0, 1],
      winnerSpec: sidePotSpec,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });

    assert.deepEqual(
      result.potPills.map((p) => ({ kind: p.kind, label: p.label, amountChips: p.amountChips })),
      [
        { kind: 'main', label: 'Main Pot', amountChips: 14100 },
        { kind: 'side', label: 'Side Pot', amountChips: 1200 },
      ]
    );
    assert.deepEqual(result.winnerBannerLines, [
      'Richard won Main Pot (14,100) · Pair of Queens',
      'Tex Torres won Side Pot (1,200) · Pair of Tens',
    ]);
    assert.equal(result.winningReasonLabel, null);
    assert.equal(result.winnerLabelBySeat.get(0), 'WIN +14,100');
    assert.equal(result.winnerLabelBySeat.get(1), 'WIN +1,200');
    assert.equal(result.winnerLabelBySeat.get(2), undefined);
  });

  it('localizes Main Pot / Side Pot banners and WIN badges cleanly in zh-CN', () => {
    const result = resolveTablePotDisplay({
      phase: 'SHOWDOWN',
      seats: [
        { seatIndex: 0, name: 'Richard', totalInvestedBb: 235, folded: false, allIn: true, cards: richardCards, revealCards: true },
        { seatIndex: 1, name: 'Tex Torres', totalInvestedBb: 265, folded: false, allIn: false, cards: texCards, revealCards: true },
        { seatIndex: 2, name: 'Chloe Park', totalInvestedBb: 265, folded: false, allIn: false, cards: chloeCards, revealCards: true },
      ],
      board,
      potBb: 765,
      winnerSeatIndices: [0, 1],
      winnerSpec: sidePotSpec,
      wonByFold: false,
      locale: 'zh-CN',
      bbToChips,
      eliminatedNames: ['Chloe Park'],
    });

    assert.equal(result.potPills[0].label, '主池');
    assert.equal(result.potPills[1].label, '边池');
    assert.deepEqual(result.winnerBannerLines, [
      'Richard 赢得主池 (14,100) · 一对 Q',
      'Tex Torres 赢得边池 (1,200) · 一对 10',
      'Chloe Park 已淘汰',
    ]);
    assert.equal(result.winnerLabelBySeat.get(0), '赢 +14,100');
    assert.equal(result.winnerLabelBySeat.get(1), '赢 +1,200');
  });

  it('keeps live side pots visible before showdown using buildPots from committed chips', () => {
    const result = resolveTablePotDisplay({
      phase: 'TURN',
      seats: [
        { seatIndex: 0, name: 'Richard', totalInvestedBb: 235, folded: false, allIn: true },
        { seatIndex: 1, name: 'Tex Torres', totalInvestedBb: 265, folded: false, allIn: false },
        { seatIndex: 2, name: 'Chloe Park', totalInvestedBb: 265, folded: false, allIn: false },
      ],
      board: board.slice(0, 4),
      potBb: 765,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });

    assert.deepEqual(
      result.potPills.map((p) => ({ label: p.label, amountChips: p.amountChips })),
      [
        { label: 'Main Pot', amountChips: 14100 },
        { label: 'Side Pot', amountChips: 1200 },
      ]
    );
    assert.equal(result.winnerBannerLines, null);
  });

  it('excludes uncalled excess returns from contested pot pills and payout badges', () => {
    const result = resolveTablePotDisplay({
      phase: 'SHOWDOWN',
      seats: [
        { seatIndex: 0, name: 'Richard', totalInvestedBb: 100, folded: false, allIn: true },
        { seatIndex: 1, name: 'Tex Torres', totalInvestedBb: 150, folded: false, allIn: false },
      ],
      board,
      potBb: 250,
      winnerSeatIndices: [1],
      winnerSpec: {
        type: 'showdown',
        winners: [{ name: 'Tex Torres', isHero: false, position: 'UTG' }],
        potBb: 200,
        handLabel: 'Pair of Tens',
        isSplit: false,
        potBreakdowns: [
          {
            potIndex: 0,
            amountBb: 200,
            winners: [{ seatIndex: 1, name: 'Tex Torres', isHero: false, position: 'UTG', payoutBb: 200 }],
            handLabel: 'Pair of Tens',
            isSplit: false,
          },
          {
            potIndex: 1,
            amountBb: 50,
            winners: [{ seatIndex: 1, name: 'Tex Torres', isHero: false, position: 'UTG', payoutBb: 50 }],
            isSplit: false,
            isUncalledReturn: true,
          },
        ],
      },
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });

    assert.equal(result.potPills.length, 1);
    assert.equal(result.potPills[0].amountChips, 4000);
    assert.equal(result.winnerLabelBySeat.get(1), 'WIN +4,000');
    assert.equal(result.winnerBannerLines, null);
    assert.equal(result.winningReasonLabel, 'Pair of Tens');
  });

  it('numbers multiple side pots clearly when 3+ contested pots exist', () => {
    const result = resolveTablePotDisplay({
      phase: 'SHOWDOWN',
      seats: [
        { seatIndex: 0, name: 'A', totalInvestedBb: 20, folded: false, allIn: true },
        { seatIndex: 1, name: 'B', totalInvestedBb: 50, folded: false, allIn: true },
        { seatIndex: 2, name: 'C', totalInvestedBb: 100, folded: false, allIn: false },
        { seatIndex: 3, name: 'D', totalInvestedBb: 100, folded: false, allIn: false },
      ],
      board,
      potBb: 270,
      winnerSeatIndices: [0, 1, 2],
      winnerSpec: {
        type: 'showdown',
        winners: [
          { name: 'A', isHero: true, position: 'SB' },
          { name: 'B', isHero: false, position: 'BB' },
          { name: 'C', isHero: false, position: 'UTG' },
        ],
        potBb: 270,
        isSplit: false,
        potBreakdowns: [
          {
            potIndex: 0,
            amountBb: 80,
            winners: [{ seatIndex: 0, name: 'A', isHero: true, position: 'SB', payoutBb: 80 }],
            handLabel: 'Flush, Ace-high',
            isSplit: false,
          },
          {
            potIndex: 1,
            amountBb: 90,
            winners: [{ seatIndex: 1, name: 'B', isHero: false, position: 'BB', payoutBb: 90 }],
            handLabel: 'Pair of Queens',
            isSplit: false,
          },
          {
            potIndex: 2,
            amountBb: 100,
            winners: [{ seatIndex: 2, name: 'C', isHero: false, position: 'UTG', payoutBb: 100 }],
            handLabel: 'Pair of Tens',
            isSplit: false,
          },
        ],
      },
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });

    assert.deepEqual(
      result.potPills.map((p) => p.label),
      ['Main Pot', 'Side Pot 1', 'Side Pot 2']
    );
    assert.deepEqual(result.winnerBannerLines, [
      'A won Main Pot (1,600) · Flush, Ace-high',
      'B won Side Pot 1 (1,800) · Pair of Queens',
      'C won Side Pot 2 (2,000) · Pair of Tens',
    ]);
  });

  it('preserves Everyone folded reason for uncontested wins', () => {
    const en = resolveTablePotDisplay({
      phase: 'SHOWDOWN',
      seats: [{ seatIndex: 0, name: 'You', totalInvestedBb: 5, folded: false, allIn: false }],
      board: [],
      potBb: 10,
      winnerSeatIndices: [0],
      winnerSpec: {
        type: 'uncontested',
        winners: [{ name: 'You', isHero: true, position: 'BTN' }],
        potBb: 10,
        isSplit: false,
      },
      wonByFold: true,
      locale: 'en',
      bbToChips,
    });
    assert.equal(en.winningReasonLabel, 'Everyone folded');
    assert.equal(en.winnerBannerLines, null);
    assert.equal(en.winnerLabelBySeat.get(0), 'WIN +200');

    const zh = resolveTablePotDisplay({
      phase: 'SHOWDOWN',
      seats: [{ seatIndex: 0, name: '你', totalInvestedBb: 5, folded: false, allIn: false }],
      board: [],
      potBb: 10,
      winnerSeatIndices: [0],
      winnerSpec: {
        type: 'uncontested',
        winners: [{ name: '你', isHero: true, position: 'BTN' }],
        potBb: 10,
        isSplit: false,
      },
      wonByFold: true,
      locale: 'zh-CN',
      bbToChips,
    });
    assert.equal(zh.winningReasonLabel, '所有人弃牌');
    assert.equal(zh.winnerLabelBySeat.get(0), '赢 +200');
  });

  it('translates common poker hand labels cleanly for zh-CN', () => {
    assert.equal(translateHandLabelPlain('Pair of Queens', 'zh-CN'), '一对 Q');
    assert.equal(translateHandLabelPlain('Pair of Tens', 'zh-CN'), '一对 10');
    assert.equal(translateHandLabelPlain('Two Pair, Aces & Kings', 'zh-CN'), '两对（A 与 K）');
    assert.equal(translateHandLabelPlain('Full House, Tens full of Fours', 'zh-CN'), '葫芦（10 带 4）');
    assert.equal(translateHandLabelPlain('King-high', 'zh-CN'), 'K 高牌');
  });

  it('does not invent a side pot for unequal live bets when no contender is all-in', () => {
    const result = resolveTablePotDisplay({
      phase: 'PREFLOP',
      seats: [
        { seatIndex: 0, name: 'You', totalInvestedBb: 0, folded: false, allIn: false },
        { seatIndex: 1, name: 'SB', totalInvestedBb: 0.5, folded: true, allIn: false },
        { seatIndex: 2, name: 'BB', totalInvestedBb: 1, folded: false, allIn: false },
        { seatIndex: 3, name: 'UTG', totalInvestedBb: 3, folded: false, allIn: false },
      ],
      board: [],
      potBb: 4.5,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });
    assert.equal(result.potPills.length, 1);
    assert.equal(result.potPills[0].amountChips, 90);
  });

  it('falls back cleanly without throwing on synthetic/corrupted ledgers', () => {
    const result = resolveTablePotDisplay({
      phase: 'FLOP',
      seats: [
        { seatIndex: 0, name: 'You', totalInvestedBb: 1, folded: false, allIn: true },
        { seatIndex: 1, name: 'Bot', totalInvestedBb: 5, folded: true, allIn: false },
      ],
      board: board.slice(0, 3),
      potBb: 6,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });
    assert.equal(result.potPills.length, 1);
    assert.equal(result.potPills[0].amountChips, 120);
  });

  it('keeps preflop short-stack all-in with unacted blinds as 1 pot (no bogus Side Pot 1/2)', () => {
    const result = resolveTablePotDisplay({
      phase: 'PREFLOP',
      seats: [
        { seatIndex: 0, name: 'SB', totalInvestedBb: 0.5, folded: false, allIn: false },
        { seatIndex: 1, name: 'BB', totalInvestedBb: 1, folded: false, allIn: false },
        { seatIndex: 2, name: 'UTG', totalInvestedBb: 5, folded: false, allIn: true },
        { seatIndex: 3, name: 'HJ', totalInvestedBb: 5, folded: false, allIn: false },
      ],
      board: [],
      potBb: 11.5,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });
    assert.equal(result.potPills.length, 1);
    assert.equal(result.potPills[0].amountChips, 230);
  });

  it('splits preflop short-stack all-in + 2 deeper callers with unacted blinds into Main Pot and Side Pot only', () => {
    const result = resolveTablePotDisplay({
      phase: 'PREFLOP',
      seats: [
        { seatIndex: 0, name: 'SB', totalInvestedBb: 0.5, folded: false, allIn: false },
        { seatIndex: 1, name: 'BB', totalInvestedBb: 1, folded: false, allIn: false },
        { seatIndex: 2, name: 'UTG', totalInvestedBb: 5, folded: false, allIn: true },
        { seatIndex: 3, name: 'HJ', totalInvestedBb: 15, folded: false, allIn: false },
        { seatIndex: 4, name: 'CO', totalInvestedBb: 15, folded: false, allIn: false },
      ],
      board: [],
      potBb: 36.5,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });
    assert.deepEqual(
      result.potPills.map((p) => ({ label: p.label, amountChips: p.amountChips })),
      [
        { label: 'Main Pot', amountChips: 330 },
        { label: 'Side Pot', amountChips: 400 },
      ]
    );
  });

  it('ignores unacted active bets when slicing postflop live side pots', () => {
    const result = resolveTablePotDisplay({
      phase: 'FLOP',
      seats: [
        { seatIndex: 0, name: 'UTG', totalInvestedBb: 20, folded: false, allIn: true },
        { seatIndex: 1, name: 'HJ', totalInvestedBb: 30, folded: false, allIn: false },
        { seatIndex: 2, name: 'CO', totalInvestedBb: 60, folded: false, allIn: false },
        { seatIndex: 3, name: 'BTN', totalInvestedBb: 60, folded: false, allIn: false },
      ],
      board: board.slice(0, 3),
      potBb: 170,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });
    assert.deepEqual(
      result.potPills.map((p) => ({ label: p.label, amountChips: p.amountChips })),
      [
        { label: 'Main Pot', amountChips: 1600 },
        { label: 'Side Pot', amountChips: 1800 },
      ]
    );
  });

  it('keeps live uncalled bet above an all-in in a single pot before action closes', () => {
    const result = resolveTablePotDisplay({
      phase: 'TURN',
      seats: [
        { seatIndex: 0, name: 'UTG', totalInvestedBb: 20, folded: false, allIn: true },
        { seatIndex: 1, name: 'HJ', totalInvestedBb: 20, folded: false, allIn: false },
        { seatIndex: 2, name: 'CO', totalInvestedBb: 35, folded: false, allIn: false },
      ],
      board: board.slice(0, 4),
      potBb: 75,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });
    assert.equal(result.potPills.length, 1);
    assert.equal(result.potPills[0].amountChips, 1500);
  });

  it('still shows Side Pot 1 and Side Pot 2 live when 2 distinct all-in caps exist below deeper stacks', () => {
    const result = resolveTablePotDisplay({
      phase: 'FLOP',
      seats: [
        { seatIndex: 0, name: 'A', totalInvestedBb: 20, folded: false, allIn: true },
        { seatIndex: 1, name: 'B', totalInvestedBb: 50, folded: false, allIn: true },
        { seatIndex: 2, name: 'C', totalInvestedBb: 100, folded: false, allIn: false },
        { seatIndex: 3, name: 'D', totalInvestedBb: 100, folded: false, allIn: false },
      ],
      board: board.slice(0, 3),
      potBb: 270,
      winnerSeatIndices: [],
      winnerSpec: null,
      wonByFold: false,
      locale: 'en',
      bbToChips,
    });
    assert.deepEqual(
      result.potPills.map((p) => ({ label: p.label, amountChips: p.amountChips })),
      [
        { label: 'Main Pot', amountChips: 1600 },
        { label: 'Side Pot 1', amountChips: 1800 },
        { label: 'Side Pot 2', amountChips: 2000 },
      ]
    );
  });
});
