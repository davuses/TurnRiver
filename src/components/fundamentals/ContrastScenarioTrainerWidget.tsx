import { useState } from 'react';
import { GitCompare, ShieldCheck } from 'lucide-react';
import { cardCodeToCard, parseCardCodes } from '../../domain';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

interface ContrastVariant {
  id: 'A' | 'B';
  badgeEn: string;
  badgeZh: string;
  boardCards?: string[];
  changedAssumptionEn: string;
  changedAssumptionZh: string;
  recommendedLineEn: string;
  recommendedLineZh: string;
  explanationEn: string;
  explanationZh: string;
}

interface ContrastPreset {
  id: string;
  titleEn: string;
  titleZh: string;
  sharedSetupEn: string;
  sharedSetupZh: string;
  heroCards?: string[];
  boardCards?: string[];
  variantA: ContrastVariant;
  variantB: ContrastVariant;
}

const CONTRAST_PRESETS: readonly ContrastPreset[] = [
  {
    id: 'f08_cash_vs_live_etiquette',
    titleEn: 'Live Table Rule: Silent Single Oversized Chip vs. Verbal “Raise”',
    titleZh: '线下牌桌礼仪对照：沉默扔单枚大筹码 vs. 先口头宣告“Raise”',
    sharedSetupEn: 'Live cash game ($1/$2). Opponent bets $10 on the flop. You reach for a single $25 chip.',
    sharedSetupZh: '线下现金局（$1/$2）。翻牌圈对手下注 $10，你拿起一枚 $25 大面额筹码。',
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: Toss One $25 Chip Silently',
      badgeZh: '变体 A：沉默扔出一枚 $25 筹码',
      changedAssumptionEn: 'No verbal declaration before releasing the single oversized chip.',
      changedAssumptionZh: '出手前未做任何口头宣告。',
      recommendedLineEn: 'Ruled as a CALL ($10) — dealer gives $15 change.',
      recommendedLineZh: '判为跟注（$10）——荷官找回 $15 零钱。',
      explanationEn: 'Under standard TDA & Robert’s Rules, a single silent oversized chip facing a bet is ALWAYS a call, preventing accidental raises.',
      explanationZh: '按主流 TDA 与 Robert’s Rules，面对下注沉默扔出单枚大筹码一律视为跟注，避免玩家误操作加注。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: Say “Raise to 25” First, Then Put In $25',
      badgeZh: '变体 B：先口头宣告“加注至 25”再放筹码',
      changedAssumptionEn: 'Clear verbal declaration in turn before moving chips.',
      changedAssumptionZh: '轮到自己时先清晰口头宣告再移动筹码。',
      recommendedLineEn: 'Binding RAISE to $25 — clear, legal, and unambiguous.',
      recommendedLineZh: '有效加注至 $25 —— 清晰合规、无任何争议。',
      explanationEn: 'Verbal declarations in turn are binding and take precedence. Announcing your action first is the safest habit in any live room.',
      explanationZh: '轮到自己时的口头宣告具有最高约束力。先报动作再放筹码是线下牌桌最安全的习惯。',
    },
  },
  {
    id: 's04_texture_contrast',
    titleEn: 'Same Top Pair (K♦ Q♣) Across Two Textures',
    titleZh: '同一顶对（K♦ Q♣）在两种牌面结构下的对照',
    sharedSetupEn: 'Hero holds K♦ Q♣ (Top Pair, strong kicker) at 100 BB.',
    sharedSetupZh: 'Hero 持 K♦ Q♣（顶对强踢脚），100 BB 有效后手。',
    heroCards: ['Kd', 'Qc'],
    boardCards: ['Kh', 'Jh', 'Th'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: Dry & Static (K♠ 7♣ 2♦ HU)',
      badgeZh: '变体 A：干且静态（K♠ 7♣ 2♦ 单挑）',
      changedAssumptionEn: 'Dry rainbow flop heads-up vs. wide BB.',
      changedAssumptionZh: '干燥彩虹面单挑宽大盲范围。',
      recommendedLineEn: 'Clear Value Hand — bet for multi-street value.',
      recommendedLineZh: '清晰价值牌 —— 多街稳定价值下注。',
      explanationEn: 'Few turn cards change the nuts; KQ dominates weaker Kx and middle pairs.',
      explanationZh: '极少转牌改写局势；KQ 全面压制弱 Kx 与中对。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: Wet & Dynamic (K♥ J♥ T♥ 3-Way)',
      badgeZh: '变体 B：湿润动态（K♥ J♥ T♥ 三人池）',
      changedAssumptionEn: 'Monotone connected 3-way board; Hero has zero hearts.',
      changedAssumptionZh: '三人单花连张面，Hero 无红桃。',
      recommendedLineEn: 'Downgraded Bluff-Catcher — check/control or fold to heavy 3-way pressure.',
      recommendedLineZh: '降级为抓诈唬牌 —— 控池或在三人重压下弃牌。',
      explanationEn: 'Flushes, AQ/Q9 straights, two pairs, and sets dominate naked top pair.',
      explanationZh: '同花、顺子、两对与暗三全面压制无红桃的裸顶对。',
    },
  },
  {
    id: 's05_bet_vs_check',
    titleEn: 'Same River Missed Draw vs. Two Opponent Profiles',
    titleZh: '同一河牌错失听牌对抗两种对手画像',
    sharedSetupEn: 'River K♠ 9♦ 6♣ 2♠ 4♥. Hero holds Q♥ J♥ (Queen-high, zero showdown value).',
    sharedSetupZh: '河牌 K♠ 9♦ 6♣ 2♠ 4♥。Hero 持 Q♥ J♥（Q 高，无摊牌价值）。',
    heroCards: ['Qh', 'Jh'],
    boardCards: ['Ks', '9d', '6c', '2s', '4h'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: vs. Passive Calling Station',
      badgeZh: '变体 A：对抗被动跟注站',
      changedAssumptionEn: 'Villain calls river with any pair (fold equity ~15% < α 42.9%).',
      changedAssumptionZh: '对手拿任意对子都会跟注（弃牌率 ~15% < α 42.9%）。',
      recommendedLineEn: 'Check & Give Up — save chips when bluffs cannot clear α.',
      recommendedLineZh: '过牌放弃 —— 弃牌率低于 α 时绝不硬诈唬。',
      explanationEn: 'Bluff EV is negative whenever actual fold frequency falls short of B / (P + B).',
      explanationZh: '当真实弃牌率低于 B / (P + B) 时，纯诈唬 EV 必然为负。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: vs. Tight-Passive Folder',
      badgeZh: '变体 B：对抗紧弱弃牌型',
      changedAssumptionEn: 'Villain folds >60% of one-pair hands vs. 75% pot bet (exceeds α 42.9%).',
      changedAssumptionZh: '对手面对 75% 底池下注弃掉 >60% 单对（远超 α 42.9%）。',
      recommendedLineEn: 'Bluff ~75% Pot — fold equity prints +EV.',
      recommendedLineZh: '诈唬约 75% 底池 —— 高弃牌率稳定正 EV。',
      explanationEn: 'Outcome-blind math: 60% fold rate against 42.9% break-even α is strongly +EV even if called occasionally.',
      explanationZh: '结果无关数学：60% 弃牌率远超 42.9% 平衡点，即便偶尔被抓依然长期盈利。',
    },
  },
  {
    id: 's06_spr_geometry',
    titleEn: 'Same TPTK (A♠ K♦) at SPR 2.5 vs. SPR 18',
    titleZh: '同一顶对顶踢脚（A♠ K♦）在 SPR 2.5 vs. SPR 18',
    sharedSetupEn: 'Flop K♠ 8♣ 3♦. Hero holds A♠ K♦.',
    sharedSetupZh: '翻牌 K♠ 8♣ 3♦。Hero 持 A♠ K♦。',
    heroCards: ['As', 'Kd'],
    boardCards: ['Ks', '8c', '3d'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: 3-Bet Pot (SPR = 2.5)',
      badgeZh: '变体 A：3-Bet 低底池比（SPR = 2.5）',
      changedAssumptionEn: 'Pot 24 BB, effective stack 60 BB.',
      changedAssumptionZh: '底池 24 BB，有效后手 60 BB。',
      recommendedLineEn: 'Comfortable 2–3 Street Value Commitment.',
      recommendedLineZh: '稳健 2–3 街价值打光。',
      explanationEn: 'Low SPR compresses remaining stacks so TPTK easily plays for stacks.',
      explanationZh: '低 SPR 压缩后手深度，顶对顶踢脚可轻松追求全下价值。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: Deep 3-Bet Pot (SPR = 18)',
      badgeZh: '变体 B：深筹码 3-Bet 池（SPR = 18）',
      changedAssumptionEn: 'Same 24 BB pot, opponent and ranges. Effective stack rises to 432 BB.',
      changedAssumptionZh: '底池仍为 24 BB，对手和双方范围不变。有效后手增至 432 BB。',
      recommendedLineEn: 'Pot Control / Disciplined Fold vs. Heavy Deep Pressure.',
      recommendedLineZh: '控池并在深筹码重压下果断弃牌。',
      explanationEn: 'Weaker kings may pay a small bet but rarely risk 18 pots.',
      explanationZh: '较弱的 K 可能跟小注，但很少投入 18 倍底池。',
    },
  },
  {
    id: 's07_flop_contrast',
    titleEn: 'Same UTG Hand (Q♠ J♠) on High vs. Low Connected Flop',
    titleZh: '同一 UTG 手牌（Q♠ J♠）在高牌面 vs. 低连张面',
    sharedSetupEn: 'UTG opened Q♠ J♠, BB called (100 BB HU). BB checks flop.',
    sharedSetupZh: 'UTG 持 Q♠ J♠ 开池，大盲跟注（100 BB 单挑）。大盲翻牌过牌。',
    heroCards: ['Qs', 'Js'],
    boardCards: ['As', 'Kd', '4c'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: A♠ K♦ 4♣ (UTG Range Advantage)',
      badgeZh: '变体 A：A♠ K♦ 4♣（UTG 范围优势）',
      changedAssumptionEn: 'UTG holds AA, KK, AK, AQ; BB’s flatting range is capped.',
      changedAssumptionZh: 'UTG 拥有全部 AA/KK/AK，大盲平跟范围顶端封顶。',
      recommendedLineEn: 'Frequent Small C-Bet (25%–33% pot) + gutshot backup.',
      recommendedLineZh: '高频小额 C-Bet（25%–33% 底池）并带卡顺补牌。',
      explanationEn: 'Massive range and nut advantage lets UTG c-bet cheaply and profitably.',
      explanationZh: '巨大的范围与坚果优势支持 UTG 低成本高频持续下注。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: 7♥ 6♥ 5♠ (BB Nut Advantage)',
      badgeZh: '变体 B：7♥ 6♥ 5♠（大盲坚果优势）',
      changedAssumptionEn: 'BB connects heavily with straights, two pairs, and sets.',
      changedAssumptionZh: '大盲范围密集击中顺子、两对与暗三。',
      recommendedLineEn: 'Check Back — avoid walking into frequent BB check-raises.',
      recommendedLineZh: '过牌 —— 避免拿空气撞上大盲高频过牌加注。',
      explanationEn: 'Never auto-c-bet 100% of flops without checking whose range the board favors.',
      explanationZh: '切勿脱离范围归属无脑 100% 持续下注。',
    },
  },
  {
    id: 's08_turn_scare_card',
    titleEn: 'Same Flop Top Pair (A♠ Q♦) on Brick vs. Flush Turn',
    titleZh: '同一翻牌顶对（A♠ Q♦）在白板转牌 vs. 成花转牌',
    sharedSetupEn: 'Flop Q♥ 7♥ 3♣, Hero c-bet A♠ Q♦, BB called. BB checks turn.',
    sharedSetupZh: '翻牌 Q♥ 7♥ 3♣，Hero 持 A♠ Q♦ 持续下注，大盲跟注。转牌大盲过牌。',
    heroCards: ['As', 'Qd'],
    boardCards: ['Qh', '7h', '3c'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: Brick Turn 2♦',
      badgeZh: '变体 A：白板转牌 2♦',
      boardCards: ['Qh', '7h', '3c', '2d'],
      changedAssumptionEn: '2♦ completes zero draws; AQ still dominates Qx and charges hearts.',
      changedAssumptionZh: '2♦ 未补齐任何听牌；AQ 继续压制弱 Qx 并向红桃收费。',
      recommendedLineEn: 'Second-Barrel (~66%–75% pot) for Value.',
      recommendedLineZh: '二次开火（约 66%–75% 底池）拿价值。',
      explanationEn: 'Static turn keeps AQ ahead of Villain’s flop calling range.',
      explanationZh: '静态转牌使 AQ 依然大幅领先对手翻牌跟注范围。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: Flush-Completing Turn 8♥',
      badgeZh: '变体 B：成花转牌 8♥',
      boardCards: ['Qh', '7h', '3c', '8h'],
      changedAssumptionEn: '8♥ completes heart flushes and improves 87/Q8 two pairs; Hero has no heart.',
      changedAssumptionZh: '8♥ 补齐红桃同花并加强 87/Q8 两对，Hero 无红桃阻断牌。',
      recommendedLineEn: 'Check Back to Pot-Control & Realize Showdown Value.',
      recommendedLineZh: '过牌控池，保住中等摊牌价值。',
      explanationEn: 'Checking avoids getting check-raised off equity on a card that favors BB.',
      explanationZh: '在极利于对手的转牌上过牌可避免被迫弃掉有效胜率。',
    },
  },
  {
    id: 's09_river_terminal',
    titleEn: 'Same River Bluff-Catcher (K♦ T♦) vs. Aggressive vs. Tight River Bet',
    titleZh: '同一河牌抓诈唬牌（K♦ T♦）对抗激进 vs. 极紧下注',
    sharedSetupEn: 'River K♣ 9♠ 5♦ 2♣ 4♥. Hero holds K♦ T♦ (no club blocker).',
    sharedSetupZh: '河牌 K♣ 9♠ 5♦ 2♣ 4♥。Hero 持 K♦ T♦（无梅花，不阻断错失梅花诈唬）。',
    heroCards: ['Kd', 'Td'],
    boardCards: ['Kc', '9s', '5d', '2c', '4h'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: Half-Pot Bet vs. Polarized Aggressor (~35% bluffs)',
      badgeZh: '变体 A：半池下注对抗极化激进对手（约 35% 诈唬）',
      changedAssumptionEn: 'ReqEq = 25.0%; Villain bluffs missed club & straight draws.',
      changedAssumptionZh: '需 25.0% 胜率；对手会诈唬错失梅花与顺子听牌。',
      recommendedLineEn: 'Call (+EV terminal bluff-catch: 35% > 25%).',
      recommendedLineZh: '跟注（正 EV 终局抓诈唬：35% > 25%）。',
      explanationEn: 'Zero cards to come: simple terminal pot-odds math favors calling.',
      explanationZh: '河牌无后续发牌，终局赔率清晰支持跟注。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: Full-Pot Bet vs. Ultra-Tight Passive (<5% bluffs)',
      badgeZh: '变体 B：满池下注对抗极紧被动对手（<5% 诈唬）',
      changedAssumptionEn: 'ReqEq = 33.3%; Villain almost never bluffs missed draws.',
      changedAssumptionZh: '需 33.3% 胜率；对手几乎从不诈唬错失听牌。',
      recommendedLineEn: 'Exploitative Fold (<10% equity vs. 33.3% needed).',
      recommendedLineZh: '剥削性弃牌（胜率 <10%，远低于 33.3%）。',
      explanationEn: 'Terminal EV turns deeply negative when Villain under-bluffs.',
      explanationZh: '对手严重低频诈唬时，跟注终局 EV 显著为负。',
    },
  },
  {
    id: 's10_hu_vs_multiway',
    titleEn: 'Same Ace-High (A♣ 9♣) on K♦ 7♣ 3♠: Heads-Up vs. 4-Way',
    titleZh: '同一 A 高（A♣ 9♣）在 K♦ 7♣ 3♠：单挑 vs. 四人底池',
    sharedSetupEn: 'Flop K♦ 7♣ 3♠. Hero holds A♣ 9♣.',
    sharedSetupZh: '翻牌 K♦ 7♣ 3♠。Hero 持 A♣ 9♣。',
    heroCards: ['Ac', '9c'],
    boardCards: ['Kd', '7c', '3s'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: Heads-Up IP vs. BB',
      badgeZh: '变体 A：按钮位单挑大盲',
      changedAssumptionEn: 'Only 1 opponent to fold out; Hero acts last.',
      changedAssumptionZh: '只需逼弃 1 名对手，且 Hero 最后行动。',
      recommendedLineEn: 'Small C-Bet (33% pot) or Check Back both viable.',
      recommendedLineZh: '小额 C-Bet（33% 底池）或过牌均合理。',
      explanationEn: 'High heads-up fold equity and strong BTN range advantage.',
      explanationZh: '单挑弃牌率高，且按钮位范围优势明显。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: 4-Way Pot with CO & BTN Behind',
      badgeZh: '变体 B：四人底池且 CO/BTN 在身后',
      changedAssumptionEn: '3 opponents (2 acting behind IP); shared defense burden.',
      changedAssumptionZh: '3 名对手（2 人在身后占位置优势），多人防守分摊。',
      recommendedLineEn: 'Check — fold equity collapses multiway with players behind.',
      recommendedLineZh: '过牌 —— 多人底池且身后有人时弃牌率骤降。',
      explanationEn: 'Getting 3 players to fold simultaneously is far rarer than getting 1 player to fold.',
      explanationZh: '同时逼弃 3 人的概率远低于单挑逼弃 1 人。',
    },
  },
  {
    id: 's11_opponent_exploit',
    titleEn: 'Same River TPTK (A♠ K♦) Facing Nit vs. LAG Check-Raise',
    titleZh: '同一河牌顶对顶踢脚（A♠ K♦）面对紧弱 vs. 松凶过牌加注',
    sharedSetupEn: 'K♣ 9♦ 6♠ 2♥ 4♣. Bet 10 into 20 BB, face a raise to 30. Calling needs 20/80 = 25%.',
    sharedSetupZh: 'K♣ 9♦ 6♠ 2♥ 4♣。底池 20 BB，下注 10，被加注到 30。跟注需 20/80 = 25%。',
    heroCards: ['As', 'Kd'],
    boardCards: ['Kc', '9d', '6s', '2h', '4c'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: 250-Hand Nit (AF 0.8)',
      badgeZh: '变体 A：250 手紧弱型（AF 0.8）',
      changedAssumptionEn: 'Four raises in 40 opportunities. Assume a 10% bluff share.',
      changedAssumptionZh: '40 次机会中加注 4 次，假设其中诈唬占比为 10%。',
      recommendedLineEn: 'Disciplined Exploitative Fold.',
      recommendedLineZh: '果断剥削性弃牌。',
      explanationEn: '10% falls short of 25%. Overall aggression cannot establish this share.',
      explanationZh: '10% 低于 25%。仅靠整体激进度无法确定该占比。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: 250-Hand Hyper-LAG (AF 4.5)',
      badgeZh: '变体 B：250 手超激进松凶（AF 4.5）',
      changedAssumptionEn: 'Twelve raises in 40 opportunities. Assume a 40% bluff share.',
      changedAssumptionZh: '40 次机会中加注 12 次，假设其中诈唬占比为 40%。',
      recommendedLineEn: 'Call Down to Catch Missed-Draw Bluffs.',
      recommendedLineZh: '跟注抓其高频错失听牌诈唬。',
      explanationEn: 'Adjust to observed evidence rather than playing statically.',
      explanationZh: '根据可靠证据动态剥削，拒绝一成不变的静态打法。',
    },
  },
  {
    id: 's12_capstone_transfer',
    titleEn: 'Capstone Counterfactual: 9♠ 8♠ Combo Draw (HU Deep vs. 3-Way All-In)',
    titleZh: '结业对照：9♠ 8♠ 组合听牌（深码单挑 vs. 三人全下）',
    sharedSetupEn: 'Flop J♠ 7♠ 2♦. Hero holds 9♠ 8♠ (flush draw + gutshot).',
    sharedSetupZh: '翻牌 J♠ 7♠ 2♦。Hero 持 9♠ 8♠（同花听牌 + 卡顺）。',
    heroCards: ['9s', '8s'],
    boardCards: ['Js', '7s', '2d'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: Deep 100 BB HU IP vs. Check',
      badgeZh: '变体 A：100 BB 深码单挑有利位面对过牌',
      changedAssumptionEn: 'Full fold equity + 12 outs + Button/CO position.',
      changedAssumptionZh: '充沛弃牌率 + 12 张补牌 + 有利位置。',
      recommendedLineEn: 'Semi-Bluff C-Bet (50%–75% pot) or occasional Check Back.',
      recommendedLineZh: '半诈唬 C-Bet（50%–75% 底池）或偶尔过牌。',
      explanationEn: 'Combines immediate fold equity with strong backup equity when called.',
      explanationZh: '兼顾即时弃牌率与被跟注后的强后备胜率。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: 3-Way All-In Facing C=200 into P_elig=500',
      badgeZh: '变体 B：三人全下 C=200 争 P_elig=500',
      changedAssumptionEn: 'Zero fold equity; must clear 28.6% terminal pot odds after discounting dirty/dominated outs.',
      changedAssumptionZh: '零弃牌率；需扣除脏补牌/更高同花压制后对比 28.6% 终局赔率。',
      recommendedLineEn: 'Call vs. Jx/sets; Fold if range is heavily higher spade draws.',
      recommendedLineZh: '对 Jx/暗三可跟注；若对手高度偏坚果花听牌则可弃牌。',
      explanationEn: 'Pure terminal pot-odds + dirty-out adjustment—never sunk cost.',
      explanationZh: '纯粹的终局赔率加脏补牌折损评估，绝不看沉没成本。',
    },
  },
  {
    id: 'r01_variance_tilt',
    titleEn: 'Outcome-Blind Review: Lucky Heater vs. Bad-Beat Downswing',
    titleZh: '结果无关复盘：好运连胜 vs. 爆冷连败',
    sharedSetupEn: 'Two 50-hand practice sessions with opposite chip results.',
    sharedSetupZh: '两场各 50 手练习，短期筹码结果截然相反。',
    variantA: {
      id: 'A',
      badgeEn: 'Session A: Three −EV Calls, Won +120 BB',
      badgeZh: '场次 A：三次负 EV 跟注，侥幸盈利 +120 BB',
      changedAssumptionEn: 'Short-term river luck masked three major pot-odds mistakes.',
      changedAssumptionZh: '短期河牌运气掩盖了三次严重底池赔率错误。',
      recommendedLineEn: 'Flag & Fix Leaks — winning does not validate −EV play.',
      recommendedLineZh: '标记并修正漏洞 —— 赢池不证明负 EV 决策正确。',
      explanationEn: 'Outcome bias during heaters is just as dangerous as tilt during downswings.',
      explanationZh: '好运期的结果偏差与逆风期的上头同样危险。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Session B: Solid +EV Play, Lost Two 80% Favorites',
      badgeZh: '场次 B：扎实正 EV 决策，连输两次 80% 优势全下',
      changedAssumptionEn: 'Normal variance (~4% chance) triggered frustration / urge to chase.',
      changedAssumptionZh: '正常波动（约 4% 概率）引发挫败感与追损冲动。',
      recommendedLineEn: 'Pause & Reset — never chase losses on tilt.',
      recommendedLineZh: '暂停休息 —— 绝不在上头时追损。',
      explanationEn: 'Shuffled hands are independent; protecting your decision process beats chasing results.',
      explanationZh: '每手洗牌独立；守护决策过程远胜于追逐短期结果。',
    },
  },
  {
    id: 'a01_icm_bubble_pressure',
    titleEn: 'Same Marginal Shove/Call: Chip-EV Cash vs. 3-Player ICM Bubble',
    titleZh: '同一边缘全下/跟注：现金桌筹码 EV vs. 三人 ICM 泡沫圈',
    sharedSetupEn: 'Three players remain (stacks 6,000 / 2,000 / 2,000). Facing an all-in from the big stack with a marginal bluff-catcher.',
    sharedSetupZh: '仅剩三人（筹码 6,000 / 2,000 / 2,000），面对大筹码全下，你持边缘抓诈唬牌。',
    heroCards: ['Ah', 'Td'],
    boardCards: ['Ks', '9c', '4d'],
    variantA: {
      id: 'A',
      badgeEn: 'Variant A: Cash Game (Linear Chip Value)',
      badgeZh: '变体 A：现金桌（筹码价值线性）',
      changedAssumptionEn: 'Every chip won equals every chip lost. Calling needs only chip-EV break-even equity.',
      changedAssumptionZh: '赢 1 筹码与输 1 筹码价值相等，只需满足筹码底池赔率即可跟注。',
      recommendedLineEn: 'Call whenever equity exceeds C / (P_elig + C).',
      recommendedLineZh: '只要胜率超过 C / (P_elig + C) 即可跟注。',
      explanationEn: 'With no payout jumps, chip EV and dollar EV are identical.',
      explanationZh: '没有名次奖金跳跃时，筹码 EV 与实际货币 EV 完全一致。',
    },
    variantB: {
      id: 'B',
      badgeEn: 'Variant B: 60/40/0 Bubble (ICM Risk Premium)',
      badgeZh: '变体 B：60/40/0 泡沫圈（ICM 风险溢价）',
      changedAssumptionEn: 'Top 2 paid (60/40/0): leader holds 48% prize equity, each short stack 26%. Busting loses 26% equity; doubling gains less.',
      changedAssumptionZh: '前两名有奖（60/40/0）：领跑者占 48% 奖金权益，两位短码各占 26%。出局损失 26%，翻倍收益更小。',
      recommendedLineEn: 'Tighten calls significantly — require extra equity above chip-EV price.',
      recommendedLineZh: '显著收紧跟注范围 —— 需要高于筹码赔率的额外风险溢价。',
      explanationEn: 'Because chips lost hurt more than equal chips gained on a payout bubble, surviving carries real prize equity.',
      explanationZh: '在泡沫圈输掉筹码的奖金损失大于赢得等量筹码的收益，因此存活本身具有可观的奖金权益。',
    },
  },
];

export const CONTRAST_PRESET_IDS: readonly string[] = CONTRAST_PRESETS.map((p) => p.id);

interface ContrastScenarioTrainerWidgetProps {
  fourColor: boolean;
  initialPresetId?: string;
}

export function ContrastScenarioTrainerWidget({
  fourColor,
  initialPresetId,
}: ContrastScenarioTrainerWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    CONTRAST_PRESETS.some((p) => p.id === initialPresetId)
      ? initialPresetId!
      : CONTRAST_PRESETS[0].id
  );
  const [revealed, setRevealed] = useState<{ A: boolean; B: boolean }>({ A: false, B: false });

  const preset =
    CONTRAST_PRESETS.find((p) => p.id === selectedPresetId) ?? CONTRAST_PRESETS[0];

  const handleChangePreset = (id: string) => {
    setSelectedPresetId(id);
    setRevealed({ A: false, B: false });
  };

  return (
    <section
      data-testid="widget-contrast-trainer"
      aria-label={isZh ? '对照场景训练器' : 'Contrast Scenario Trainer'}
      className="bg-[#0B1210] border border-[#22352E] rounded-xl p-4 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <GitCompare className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>
              {isZh
                ? '对照实验：改变单一前提，观察策略反转'
                : 'Contrast Lab: Flip One Assumption, Observe Strategy Shift'}
            </span>
          </div>
          <p className="text-xs text-slate-300">
            {isZh ? preset.titleZh : preset.titleEn}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          {isZh ? '结果无关 · 作者校验' : 'Outcome-Blind · Author-Verified'}
        </span>
      </div>

      {/* Preset Selector */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CONTRAST_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => handleChangePreset(p.id)}
            className={`min-h-[34px] px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
              p.id === preset.id
                ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                : 'bg-[#0E1614] border-[#1F2F29] text-slate-400 hover:text-slate-200'
            }`}
          >
            {p.id.slice(0, 3).toUpperCase()}
          </button>
        ))}
      </div>

      {/* Shared Context & Cards */}
      <div className="bg-[#0E1614] border border-[#1E2E28] rounded-lg p-3 space-y-2">
        <div className="text-xs text-slate-200">
          {isZh ? preset.sharedSetupZh : preset.sharedSetupEn}
        </div>
        {(preset.heroCards || preset.boardCards) && (
          <div className="flex flex-wrap items-center gap-4 pt-1">
            {preset.heroCards && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-slate-400 mr-1">Hero</span>
                {parseCardCodes(preset.heroCards).map((c, idx) => (
                  <PlayingCard key={`${c}-${idx}`} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
                ))}
              </div>
            )}
            {preset.boardCards && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-slate-400 mr-1">{isZh ? '参考公牌' : 'Board'}</span>
                {parseCardCodes(preset.boardCards).map((c, idx) => (
                  <PlayingCard key={`${c}-${idx}`} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Side-by-Side Counterfactual Variants */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {([preset.variantA, preset.variantB] as const).map((v) => {
          const isOpen = revealed[v.id];
          return (
            <div
              key={v.id}
              className="bg-[#0A100E] border border-[#1E2E28] rounded-xl p-3.5 space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="text-xs font-bold text-emerald-300">
                  {isZh ? v.badgeZh : v.badgeEn}
                </div>
                {v.boardCards && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {parseCardCodes(v.boardCards).map((c, idx) => (
                      <PlayingCard key={`${v.id}-${c}-${idx}`} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
                    ))}
                  </div>
                )}
                <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                  <span className="font-semibold">
                    {isZh ? '变化前提：' : 'Changed Assumption: '}
                  </span>
                  {isZh ? v.changedAssumptionZh : v.changedAssumptionEn}
                </div>
              </div>

              {!isOpen ? (
                <button
                  type="button"
                  onClick={() => setRevealed((prev) => ({ ...prev, [v.id]: true }))}
                  className="min-h-[44px] w-full px-3 py-2 rounded-lg bg-[#141F1B] border border-emerald-400/50 text-xs font-semibold text-emerald-200 hover:bg-[#192823] cursor-pointer"
                >
                  {isZh ? `先思考，再揭晓变体 ${v.id} 结论` : `Think First, Then Reveal Variant ${v.id}`}
                </button>
              ) : (
                <div
                  role="status"
                  aria-live="polite"
                  className="space-y-1.5 bg-[#0F1916] border border-emerald-500/30 rounded-lg p-2.5 text-xs"
                >
                  <div className="font-semibold text-white">
                    {isZh ? v.recommendedLineZh : v.recommendedLineEn}
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {isZh ? v.explanationZh : v.explanationEn}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
