import { describe, expect, it } from 'vitest';

import { isAligned, rankCandidates, sameBand } from './geometry';

const rect = (left, top, width = 100, height = 100) => ({ left, top, right: left + width, bottom: top + height, width, height });

describe('sameBand', () => {
  it('counts overlapping perpendicular extents as one band', () => {
    expect(sameBand(rect(0, 0), rect(300, 40), 'x')).toBe(true);
  });

  it('accepts centres within 8px even without overlap', () => {
    expect(sameBand(rect(0, 0, 100, 10), rect(300, 10, 100, 4), 'x')).toBe(true);
  });

  it('separates rows that are further apart', () => {
    expect(sameBand(rect(0, 0, 100, 40), rect(300, 120, 100, 40), 'x')).toBe(false);
  });
});

describe('isAligned', () => {
  it('is true when half of the smaller extent overlaps', () => {
    expect(isAligned(rect(0, 0, 100, 100), rect(140, 40, 100, 100), 'x')).toBe(true);
  });

  it('is false for a diagonal neighbour far from the line', () => {
    expect(isAligned(rect(0, 0, 100, 100), rect(140, 300, 100, 100), 'x')).toBe(false);
  });
});

describe('rankCandidates', () => {
  const current = rect(0, 0, 100, 100);

  it('filters out everything not in the chosen direction', () => {
    const left = rect(-200, 0);
    const right = rect(200, 0);
    expect(rankCandidates(current, [left, right], 'right').map(entry => entry.element)).toEqual([right]);
    expect(rankCandidates(current, [left, right], 'left').map(entry => entry.element)).toEqual([left]);
    expect(rankCandidates(current, [left, right], 'up')).toEqual([]);
  });

  it('prefers a slightly off-line neighbour in the same band over a nearer diagonal one', () => {
    const aligned = rect(120, 34, 100, 100);
    const diagonal = rect(105, 260, 100, 100);
    const ranked = rankCandidates(current, [diagonal, aligned], 'right');
    expect(ranked[0].element).toBe(aligned);
    expect(ranked[0].aligned).toBe(true);
    expect(ranked[1].aligned).toBe(false);
  });

  it('scores by axis gap plus twice the sideways drift', () => {
    const far = rect(200, 200, 100, 100); // gap 100, drift 200
    const drift = rect(300, 100, 100, 50); // gap 200, drift 75
    const ranked = rankCandidates(current, [far, drift], 'right');
    expect(ranked[0].element).toBe(drift);
    expect(ranked[0].score).toBeLessThan(ranked[1].score);
  });

  it('keeps document order on exact ties', () => {
    const first = rect(200, 0);
    const second = rect(200, 0);
    const ranked = rankCandidates(current, [first, second], 'right');
    expect(ranked.map(entry => entry.element)).toEqual([first, second]);
  });

  it('ignores controls that merely overlap the edge behind the current one', () => {
    const behind = rect(20, 0);
    expect(rankCandidates(current, [behind], 'right')).toEqual([]);
  });
});
