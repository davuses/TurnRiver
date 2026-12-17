/**
 * Savile Salon ("Private Members' Club") Design System — Single Source of Truth
 *
 * Exports the canonical palette tokens, WCAG 2.2 relative luminance & contrast
 * ratio math, required AA contrast verification pairs, and legacy cleanup
 * tracking metadata shared by unit evals and UI components.
 */

export const SAVILE_TOKENS = {
  surface: {
    obsidian: '#0D0B0A',
    espresso: '#161210',
    elevated: '#1F1915',
    ruby: '#2A1217',
    linenIvory: '#F9F5EC',
  },
  text: {
    ivory: '#F5EFE6',
    muted: '#B8ABA0',
    inkOnBrass: '#14100C',
    foldRose: '#FDA4AF',
  },
  accent: {
    brass: '#D9B36C',
    brassHover: '#E7C787',
    emerald: '#10B981',
    crimson: '#C82337',
  },
  suit: {
    spades: '#181514',
    hearts: '#C82337',
    diamonds: '#1D5AC8',
    clubs: '#0F7648',
  },
} as const;

export type SavileTokens = typeof SAVILE_TOKENS;

export const WCAG_AA_NORMAL_TEXT = 4.5;
export const WCAG_AA_UI_LARGE = 3.0;

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ContrastPairSpec {
  id: string;
  label: string;
  foreground: string;
  background: string;
  minRatio: number;
}

/**
 * Parses a 3-digit or 6-digit hex color string (with or without leading `#`)
 * into 0-255 sRGB channel integers.
 */
export function parseHexColor(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  throw new Error(`Invalid hex color: "${hex}"`);
}

function linearizeChannel(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.2 relative luminance in [0, 1] for a hex color.
 */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

/**
 * Computes WCAG 2.2 contrast ratio in [1, 21] between two hex colors.
 */
export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Canonical Savile Salon foreground/background token pairs verified against
 * WCAG 2.2 AA contrast thresholds.
 */
export const SAVILE_CONTRAST_PAIRS: readonly ContrastPairSpec[] = [
  {
    id: 'ivory-on-obsidian',
    label: 'Ivory text on Obsidian surface',
    foreground: SAVILE_TOKENS.text.ivory,
    background: SAVILE_TOKENS.surface.obsidian,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'ivory-on-espresso',
    label: 'Ivory text on Espresso surface',
    foreground: SAVILE_TOKENS.text.ivory,
    background: SAVILE_TOKENS.surface.espresso,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'ivory-on-elevated',
    label: 'Ivory text on Elevated surface',
    foreground: SAVILE_TOKENS.text.ivory,
    background: SAVILE_TOKENS.surface.elevated,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'muted-on-obsidian',
    label: 'Muted text on Obsidian surface',
    foreground: SAVILE_TOKENS.text.muted,
    background: SAVILE_TOKENS.surface.obsidian,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'muted-on-espresso',
    label: 'Muted text on Espresso surface',
    foreground: SAVILE_TOKENS.text.muted,
    background: SAVILE_TOKENS.surface.espresso,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'muted-on-elevated',
    label: 'Muted text on Elevated surface',
    foreground: SAVILE_TOKENS.text.muted,
    background: SAVILE_TOKENS.surface.elevated,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'ink-on-brass',
    label: 'Ink-on-brass text on Brass primary button',
    foreground: SAVILE_TOKENS.text.inkOnBrass,
    background: SAVILE_TOKENS.accent.brass,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'ink-on-brass-hover',
    label: 'Ink-on-brass text on Brass hover button',
    foreground: SAVILE_TOKENS.text.inkOnBrass,
    background: SAVILE_TOKENS.accent.brassHover,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'brass-on-obsidian',
    label: 'Brass accent on Obsidian surface',
    foreground: SAVILE_TOKENS.accent.brass,
    background: SAVILE_TOKENS.surface.obsidian,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'brass-on-espresso',
    label: 'Brass accent on Espresso surface',
    foreground: SAVILE_TOKENS.accent.brass,
    background: SAVILE_TOKENS.surface.espresso,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'fold-rose-on-ruby',
    label: 'Fold rose text on Ruby surface',
    foreground: SAVILE_TOKENS.text.foldRose,
    background: SAVILE_TOKENS.surface.ruby,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'spades-on-linen',
    label: 'Spades suit pip on Linen-Ivory card face',
    foreground: SAVILE_TOKENS.suit.spades,
    background: SAVILE_TOKENS.surface.linenIvory,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'hearts-on-linen',
    label: 'Hearts suit pip on Linen-Ivory card face',
    foreground: SAVILE_TOKENS.suit.hearts,
    background: SAVILE_TOKENS.surface.linenIvory,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'diamonds-on-linen',
    label: 'Diamonds suit pip on Linen-Ivory card face',
    foreground: SAVILE_TOKENS.suit.diamonds,
    background: SAVILE_TOKENS.surface.linenIvory,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
  {
    id: 'clubs-on-linen',
    label: 'Clubs suit pip on Linen-Ivory card face',
    foreground: SAVILE_TOKENS.suit.clubs,
    background: SAVILE_TOKENS.surface.linenIvory,
    minRatio: WCAG_AA_NORMAL_TEXT,
  },
] as const;

/**
 * Legacy artifacts slated for removal across Waves A/B and verified strictly
 * once the Savile Salon integration branch merges.
 */
export const LEGACY_CLEANUP_TARGETS = {
  deadDirectories: ['src/components/arena'] as readonly string[],
  legacyNavyHexes: ['#0A101B', '#0E1726', '#121B2B', '#18253A', '#0F1725'] as readonly string[],
} as const;
