/** The top of the axis: the next round number whose half is whole too, so that both can be written beside it. */
export function topOf(most: number): number {
  for (let step = 1; ; step *= 10)
    for (const round of [2, 4, 6, 10]) if (round * step >= most) return round * step;
}
