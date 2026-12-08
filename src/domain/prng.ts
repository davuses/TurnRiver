import type { CardCode } from './cards';
import { createOrderedDeck } from './cards';

const MASK64 = 0xffffffffffffffffn;
const UINT32_RANGE = 0x100000000; // 2^32

function rotl64(x: bigint, k: bigint): bigint {
  return ((x << k) | (x >> (64n - k))) & MASK64;
}

/** SplitMix64 mixing step used to expand arbitrary seeds into valid nonzero xoshiro256** state. */
function splitMix64Next(stateRef: { z: bigint }): bigint {
  stateRef.z = (stateRef.z + 0x9e3779b97f4a7c15n) & MASK64;
  let z = stateRef.z;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
  return (z ^ (z >> 31n)) & MASK64;
}

/** FNV-1a 64-bit hash to map arbitrary UTF-8 strings deterministically into seed space. */
function hashString64(input: string, initial = 0xcbf29ce484222325n): bigint {
  let h = initial & MASK64;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * 0x100000001b3n) & MASK64;
  }
  return h;
}

/**
 * Explicit 256-bit seed represented as a 64-hex-character string (or arbitrary tag string).
 */
export type Seed256 = string;

export interface DeterministicPrng {
  readonly algorithm: 'xoshiro256**';
  readonly seed: Seed256;
  nextUint64(): bigint;
  nextUint32(): number;
  /** Uniform integer in [0, bound) via rejection sampling (zero modulo bias). */
  nextIntBelow(bound: number): number;
  /** Uniform float in [0, 1) with 53 bits of precision. */
  nextFloat(): number;
  cloneState(): [bigint, bigint, bigint, bigint];
}

/**
 * Expands a Seed256 (64-hex string or arbitrary deterministic label) into 4 nonzero 64-bit words.
 */
export function expandSeedToState256(seed: Seed256): [bigint, bigint, bigint, bigint] {
  const trimmed = seed.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const s0 = BigInt(`0x${trimmed.slice(0, 16)}`);
    const s1 = BigInt(`0x${trimmed.slice(16, 32)}`);
    const s2 = BigInt(`0x${trimmed.slice(32, 48)}`);
    const s3 = BigInt(`0x${trimmed.slice(48, 64)}`);
    if ((s0 | s1 | s2 | s3) !== 0n) {
      return [s0, s1, s2, s3];
    }
    // All-zero 256-bit seed is invalid for xoshiro256**; expand through SplitMix64 deterministically.
    const ref = { z: 0x9e3779b97f4a7c15n };
    return [splitMix64Next(ref), splitMix64Next(ref), splitMix64Next(ref), splitMix64Next(ref)];
  }

  const ref = { z: hashString64(trimmed || 'turnriver-default-seed') };
  const s0 = splitMix64Next(ref);
  const s1 = splitMix64Next(ref);
  const s2 = splitMix64Next(ref);
  const s3 = splitMix64Next(ref);
  if ((s0 | s1 | s2 | s3) === 0n) {
    return [1n, 2n, 3n, 4n];
  }
  return [s0, s1, s2, s3];
}

/**
 * Pure, versioned xoshiro256** PRNG (Blackman & Vigna).
 * Note: deterministic and equidistributed, not a cryptographic cipher.
 */
export function createXoshiro256StarStar(
  seedOrState: Seed256 | readonly [bigint, bigint, bigint, bigint]
): DeterministicPrng {
  let s0: bigint;
  let s1: bigint;
  let s2: bigint;
  let s3: bigint;
  let seedLabel: Seed256;

  if (typeof seedOrState === 'string') {
    [s0, s1, s2, s3] = expandSeedToState256(seedOrState);
    seedLabel = seedOrState;
  } else {
    [s0, s1, s2, s3] = [
      seedOrState[0] & MASK64,
      seedOrState[1] & MASK64,
      seedOrState[2] & MASK64,
      seedOrState[3] & MASK64,
    ];
    if ((s0 | s1 | s2 | s3) === 0n) {
      throw new Error('xoshiro256** state cannot be all zeros');
    }
    seedLabel = [s0, s1, s2, s3].map((w) => w.toString(16).padStart(16, '0')).join('');
  }

  function nextUint64(): bigint {
    const result = (rotl64((s1 * 5n) & MASK64, 7n) * 9n) & MASK64;
    const t = (s1 << 17n) & MASK64;

    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;

    s2 ^= t;
    s3 = rotl64(s3, 45n);

    return result;
  }

  function nextUint32(): number {
    // Upper 32 bits have full linear complexity in xoshiro256**.
    return Number((nextUint64() >> 32n) & 0xffffffffn);
  }

  function nextIntBelow(bound: number): number {
    if (!Number.isInteger(bound) || bound <= 0 || bound > UINT32_RANGE) {
      throw new Error(`nextIntBelow requires integer bound in 1..2^32, got ${bound}`);
    }
    if (bound === 1) return 0;
    // Rejection threshold: smallest multiple excess 2^32 mod bound.
    // Every accepted draw in [threshold, 2^32) maps uniformly onto [0, bound).
    const threshold = (UINT32_RANGE - bound) % bound;
    while (true) {
      const draw = nextUint32();
      if (draw >= threshold) {
        return draw % bound;
      }
    }
  }

  function nextFloat(): number {
    return Number(nextUint64() >> 11n) / 9007199254740992; // 2^53
  }

  return {
    algorithm: 'xoshiro256**',
    seed: seedLabel,
    nextUint64,
    nextUint32,
    nextIntBelow,
    nextFloat,
    cloneState: () => [s0, s1, s2, s3],
  };
}

/**
 * Generates a fresh 256-bit hex seed using Web Crypto (or Node crypto).
 * Never falls back to Math.random().
 */
export function createRandomSeed256(): Seed256 {
  const bytes = new Uint8Array(32);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('crypto.getRandomValues is unavailable in this runtime');
  }
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Derives an isolated deterministic child PRNG stream (e.g., separate deck vs. bot RNG streams).
 */
export function deriveChildSeed(parentSeed: Seed256, streamTag: string): Seed256 {
  const h0 = hashString64(`${parentSeed}::${streamTag}::0`, 0xcbf29ce484222325n);
  const h1 = hashString64(`${parentSeed}::${streamTag}::1`, 0x84222325cbf29ce4n);
  const h2 = hashString64(`${parentSeed}::${streamTag}::2`, 0x100000001b39e377n);
  const h3 = hashString64(`${parentSeed}::${streamTag}::3`, 0x9e3779b97f4a7c15n);
  const ref = { z: h0 ^ rotl64(h1, 13n) ^ rotl64(h2, 29n) ^ rotl64(h3, 47n) };
  return [
    splitMix64Next(ref),
    splitMix64Next(ref),
    splitMix64Next(ref),
    splitMix64Next(ref),
  ]
    .map((w) => w.toString(16).padStart(16, '0'))
    .join('');
}

/**
 * Unbiased Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(items: readonly T[], prng: DeterministicPrng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = prng.nextIntBelow(i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Produces a reproducibly shuffled 52-card deck from an explicit 256-bit seed.
 */
export function createShuffledDeck(seed: Seed256): CardCode[] {
  const prng = createXoshiro256StarStar(seed);
  return shuffleArray(createOrderedDeck(), prng);
}
