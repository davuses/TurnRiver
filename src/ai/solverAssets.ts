export type ActionTriple = readonly [number, number, number];

export interface PreflopGtoAsset {
  readonly version: string;
  readonly generator: string;
  readonly stackBuckets: readonly number[];
  readonly format: string;
  readonly stacks: Readonly<
    Record<string, Readonly<Record<string, Readonly<Record<string, ActionTriple>>>>>
  >;
}

export interface FlopTextureBlueprint {
  readonly pfrRangeAdv: number;
  readonly pfrIpOpen: readonly ActionTriple[];
  readonly pfrOopOpen: readonly ActionTriple[];
  readonly defIpVsBet: readonly ActionTriple[];
  readonly defOopVsBet: readonly ActionTriple[];
}

export interface FlopBlueprintAsset {
  readonly version: string;
  readonly generator: string;
  readonly textureCount: number;
  readonly textures: Readonly<Record<string, FlopTextureBlueprint>>;
}

export interface LoadedSolverAssets {
  readonly preflop: PreflopGtoAsset;
  readonly flop: FlopBlueprintAsset;
}

let cachedAssets: LoadedSolverAssets | null = null;
let inflightLoad: Promise<LoadedSolverAssets | null> | null = null;

/**
 * Synchronous accessor — returns cached assets if already loaded, or loads
 * synchronously from disk when running inside Node.js (tests & `bench:ai`).
 */
export function getSolverAssetsSync(): LoadedSolverAssets | null {
  if (cachedAssets) return cachedAssets;

  // Node.js environment (tests / headless benchmark): load synchronously via dynamic require
  if (typeof process !== 'undefined' && process.versions?.node) {
    try {
      // Avoid static ESM import of 'node:fs' so Vite browser bundle stays 100% clean
      const req = Function('return typeof require !== "undefined" ? require : null')() as
        | ((id: string) => unknown)
        | null;
      if (req) {
        const fs = req('node:fs') as typeof import('node:fs');
        const path = req('node:path') as typeof import('node:path');
        const prePath = path.resolve(process.cwd(), 'public', 'solver', 'preflop-gto-v1.json');
        const flopPath = path.resolve(process.cwd(), 'public', 'solver', 'flop-blueprint-v1.json');
        if (fs.existsSync(prePath) && fs.existsSync(flopPath)) {
          cachedAssets = {
            preflop: JSON.parse(fs.readFileSync(prePath, 'utf8')) as PreflopGtoAsset,
            flop: JSON.parse(fs.readFileSync(flopPath, 'utf8')) as FlopBlueprintAsset,
          };
          return cachedAssets;
        }
      }
    } catch {
      // Fall through to async loader
    }
  }

  return null;
}

/**
 * Injects pre-loaded solver assets (used by Node ESM scripts or Web Worker init).
 */
export function setSolverAssets(assets: LoadedSolverAssets): void {
  cachedAssets = assets;
}

/**
 * Lazily fetches static solver assets in Browser / Web Worker (or loads via fs in Node ESM).
 * Safe to call repeatedly; memoizes the in-flight Promise and caches resolved assets.
 */
export async function ensureSolverAssetsLoaded(
  baseUrl?: string
): Promise<LoadedSolverAssets | null> {
  const existing = getSolverAssetsSync();
  if (existing) return existing;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    // Node ESM fallback (tsx/node without global require)
    if (typeof process !== 'undefined' && process.versions?.node) {
      try {
        const fsMod = await import(/* @vite-ignore */ 'node:fs');
        const pathMod = await import(/* @vite-ignore */ 'node:path');
        const prePath = pathMod.resolve(process.cwd(), 'public', 'solver', 'preflop-gto-v1.json');
        const flopPath = pathMod.resolve(process.cwd(), 'public', 'solver', 'flop-blueprint-v1.json');
        if (fsMod.existsSync(prePath) && fsMod.existsSync(flopPath)) {
          cachedAssets = {
            preflop: JSON.parse(fsMod.readFileSync(prePath, 'utf8')) as PreflopGtoAsset,
            flop: JSON.parse(fsMod.readFileSync(flopPath, 'utf8')) as FlopBlueprintAsset,
          };
          return cachedAssets;
        }
      } catch {
        // Continue to fetch fallback
      }
    }

    if (typeof fetch !== 'function') return null;

    try {
      const prefix =
        baseUrl !== undefined
          ? baseUrl.replace(/\/?$/, '/')
          : typeof self !== 'undefined' && 'location' in self
            ? new URL('./', self.location.href).href
            : './';
      const preUrl = new URL('solver/preflop-gto-v1.json', prefix).href;
      const flopUrl = new URL('solver/flop-blueprint-v1.json', prefix).href;

      const [preRes, flopRes] = await Promise.all([fetch(preUrl), fetch(flopUrl)]);
      if (!preRes.ok || !flopRes.ok) return null;
      const [preflop, flop] = (await Promise.all([
        preRes.json(),
        flopRes.json(),
      ])) as [PreflopGtoAsset, FlopBlueprintAsset];
      cachedAssets = { preflop, flop };
      return cachedAssets;
    } catch {
      return null;
    } finally {
      inflightLoad = null;
    }
  })();

  return inflightLoad;
}

export function selectNearestStackBucket(
  effectiveStackInBbs: number,
  buckets: readonly number[]
): string {
  let best = buckets[0] ?? 100;
  let bestDist = Infinity;
  for (const b of buckets) {
    const d = Math.abs(effectiveStackInBbs - b);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return String(best);
}
