import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import {
  contrastRatio,
  LEGACY_CLEANUP_TARGETS,
  parseHexColor,
  relativeLuminance,
  SAVILE_CONTRAST_PAIRS,
  SAVILE_TOKENS,
  WCAG_AA_NORMAL_TEXT,
  WCAG_AA_UI_LARGE,
} from './designSystem';

describe('Savile Salon Design System — WCAG 2.2 Contrast & Token Contract', () => {
  it('computes WCAG 2.2 relative luminance and contrast ratio accurately', () => {
    assert.equal(relativeLuminance('#000000'), 0);
    assert.equal(relativeLuminance('#FFFFFF'), 1);
    assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
    assert.equal(contrastRatio('#FFFFFF', '#000000'), 21);
    assert.equal(contrastRatio('#D9B36C', '#D9B36C'), 1);

    // 3-digit shorthand hex support and symmetry
    assert.deepEqual(parseHexColor('#fff'), { r: 255, g: 255, b: 255 });
    assert.deepEqual(parseHexColor('0D0B0A'), { r: 13, g: 11, b: 10 });
    assert.equal(
      contrastRatio(SAVILE_TOKENS.text.ivory, SAVILE_TOKENS.surface.obsidian),
      contrastRatio(SAVILE_TOKENS.surface.obsidian, SAVILE_TOKENS.text.ivory)
    );

    assert.throws(() => parseHexColor('not-a-color'), /Invalid hex color/);
    assert.throws(() => parseHexColor('#12345'), /Invalid hex color/);
  });

  it('exports exact canonical Savile Salon hex tokens', () => {
    assert.equal(SAVILE_TOKENS.surface.obsidian, '#0D0B0A');
    assert.equal(SAVILE_TOKENS.surface.espresso, '#161210');
    assert.equal(SAVILE_TOKENS.surface.elevated, '#1F1915');
    assert.equal(SAVILE_TOKENS.surface.ruby, '#2A1217');
    assert.equal(SAVILE_TOKENS.surface.linenIvory, '#F9F5EC');

    assert.equal(SAVILE_TOKENS.text.ivory, '#F5EFE6');
    assert.equal(SAVILE_TOKENS.text.muted, '#B8ABA0');
    assert.equal(SAVILE_TOKENS.text.inkOnBrass, '#14100C');
    assert.equal(SAVILE_TOKENS.text.foldRose, '#FDA4AF');

    assert.equal(SAVILE_TOKENS.accent.brass, '#D9B36C');
    assert.equal(SAVILE_TOKENS.accent.brassHover, '#E7C787');

    assert.equal(SAVILE_TOKENS.suit.spades, '#181514');
    assert.equal(SAVILE_TOKENS.suit.hearts, '#C82337');
    assert.equal(SAVILE_TOKENS.suit.diamonds, '#1D5AC8');
    assert.equal(SAVILE_TOKENS.suit.clubs, '#0F7648');

    // Every leaf token must be a valid 6-digit uppercase hex code
    for (const [groupName, group] of Object.entries(SAVILE_TOKENS)) {
      for (const [tokenName, value] of Object.entries(group)) {
        assert.match(
          value,
          /^#[0-9A-F]{6}$/,
          `SAVILE_TOKENS.${groupName}.${tokenName} ("${value}") must be 6-digit uppercase hex`
        );
      }
    }
  });

  it('verifies every Savile Salon foreground/background pair passes WCAG 2.2 AA', () => {
    assert.equal(WCAG_AA_NORMAL_TEXT, 4.5);
    assert.equal(WCAG_AA_UI_LARGE, 3.0);
    assert.ok(SAVILE_CONTRAST_PAIRS.length >= 15);

    for (const pair of SAVILE_CONTRAST_PAIRS) {
      const ratio = contrastRatio(pair.foreground, pair.background);
      assert.ok(
        ratio >= pair.minRatio,
        `${pair.id} (${pair.label}: ${pair.foreground} on ${pair.background}) contrast ${ratio.toFixed(2)}:1 < required ${pair.minRatio}:1`
      );
    }

    // Explicit checks for every specified pair in the Savile Salon spec
    const requiredNormalPairs: Array<[string, string, string]> = [
      ['Ivory on Obsidian', '#F5EFE6', '#0D0B0A'],
      ['Ivory on Espresso', '#F5EFE6', '#161210'],
      ['Ivory on Elevated', '#F5EFE6', '#1F1915'],
      ['Muted on Obsidian', '#B8ABA0', '#0D0B0A'],
      ['Muted on Espresso', '#B8ABA0', '#161210'],
      ['Muted on Elevated', '#B8ABA0', '#1F1915'],
      ['Ink-on-brass on Brass', '#14100C', '#D9B36C'],
      ['Ink-on-brass on Brass Hover', '#14100C', '#E7C787'],
      ['Brass on Obsidian', '#D9B36C', '#0D0B0A'],
      ['Brass on Espresso', '#D9B36C', '#161210'],
      ['Fold rose on Ruby', '#FDA4AF', '#2A1217'],
      ['Spades on Linen-Ivory', '#181514', '#F9F5EC'],
      ['Hearts on Linen-Ivory', '#C82337', '#F9F5EC'],
      ['Diamonds on Linen-Ivory', '#1D5AC8', '#F9F5EC'],
      ['Clubs on Linen-Ivory', '#0F7648', '#F9F5EC'],
    ];

    for (const [label, fg, bg] of requiredNormalPairs) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(
        ratio >= WCAG_AA_NORMAL_TEXT,
        `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 failed WCAG AA 4.5:1`
      );
    }
  });

  it('strictly enforces removal of dead legacy directories and legacy navy hex codes across src/', () => {
    assert.ok(LEGACY_CLEANUP_TARGETS.deadDirectories.includes('src/components/arena'));
    assert.ok(LEGACY_CLEANUP_TARGETS.legacyNavyHexes.length >= 3);

    for (const relDir of LEGACY_CLEANUP_TARGETS.deadDirectories) {
      assert.equal(
        existsSync(resolve(process.cwd(), relDir)),
        false,
        `Dead legacy directory "${relDir}" must be removed`
      );
    }

    const srcRoot = resolve(process.cwd(), 'src');
    const sourceFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
          sourceFiles.push(full);
        }
      }
    };
    walk(srcRoot);

    const legacyHexRegex = new RegExp(
      LEGACY_CLEANUP_TARGETS.legacyNavyHexes.map((h) => h.replace('#', '#')).join('|'),
      'i'
    );
    const offenders: string[] = [];
    for (const file of sourceFiles) {
      const rel = relative(process.cwd(), file).replace(/\\/g, '/');
      if (rel === 'src/designSystem.ts' || rel === 'src/designSystem.test.ts') continue;
      const content = readFileSync(file, 'utf8');
      const match = content.match(legacyHexRegex);
      if (match) {
        offenders.push(`${rel} (${match[0]})`);
      }
    }
    assert.deepEqual(
      offenders,
      [],
      `Legacy navy hex colors found in src/: ${offenders.join(', ')}`
    );
  });
});
