// A form has a random offset. Rotate keys within it, shuffle distractors
// independently and never mutate content shared by other learners.
export function ordered<T>(options: readonly T[], key: (o: T) => boolean, seed: number, index: number): T[] {
  const result = [...options];
  let state = (seed ^ Math.imul(index + 1, 2654435761)) >>> 0;
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 2 ** 32) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  const from = result.findIndex(key);
  if (from >= 0) {
    const to = (seed + index) % result.length;
    [result[to], result[from]] = [result[from], result[to]];
  }
  return result;
}

export const formSeed = () => Math.floor(Math.random() * 2 ** 31);
