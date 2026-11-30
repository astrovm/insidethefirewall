/** Index a fixed number of samples without stepping a floating-point counter. */
export function samples(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i);
}

/** Add two triangles per cell, wrapping the last point in each ring to the first. */
export function joinRings(out: number[], first: number, around: number, down: number): void {
  const across = samples(around);
  for (const j of samples(down)) {
    for (const i of across) {
      const a = first + j * around + i;
      const b = first + j * around + ((i + 1) % around);
      out.push(a, a + around, b, b, a + around, b + around);
    }
  }
}
