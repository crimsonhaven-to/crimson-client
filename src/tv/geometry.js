// Pure scoring over rectangles. Focus movement is decided here so the same rules
// can run against mocked layouts in jsdom.
const ALIGN_TOLERANCE = 8;

const DIRECTIONS = {
  left: { axis: 'x', perpendicular: 'y', sign: -1 },
  right: { axis: 'x', perpendicular: 'y', sign: 1 },
  up: { axis: 'y', perpendicular: 'x', sign: -1 },
  down: { axis: 'y', perpendicular: 'x', sign: 1 },
};

export function normalizeRect(rect) {
  if (!rect) return null;
  if ('left' in rect && 'right' in rect && 'top' in rect && 'bottom' in rect) return rect;
  const { x = 0, y = 0, width = 0, height = 0 } = rect;
  return { left: x, top: y, right: x + width, bottom: y + height, width, height };
}

export function rectOf(target) {
  if (!target) return null;
  if (typeof target.getBoundingClientRect === 'function') return normalizeRect(target.getBoundingClientRect());
  return normalizeRect(target);
}

function center(rect) {
  return { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 };
}

function span(rect, axis) {
  return axis === 'x' ? [rect.left, rect.right] : [rect.top, rect.bottom];
}

function overlapLength(a, b) {
  return Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
}

// Two controls share a band when their perpendicular extents overlap, or when
// their centres line up closely enough to count as the same line.
export function sameBand(first, second, axis) {
  const perpendicular = axis === 'x' ? 'y' : 'x';
  const a = span(first, perpendicular);
  const b = span(second, perpendicular);
  if (overlapLength(a, b) > 0) return true;
  const pair = perpendicular === 'y' ? [center(first).y, center(second).y] : [center(first).x, center(second).x];
  return Math.abs(pair[0] - pair[1]) <= ALIGN_TOLERANCE;
}

export function isAligned(first, second, axis) {
  const perpendicular = axis === 'x' ? 'y' : 'x';
  const a = span(first, perpendicular);
  const b = span(second, perpendicular);
  const aSize = a[1] - a[0];
  const bSize = b[1] - b[0];
  if (aSize <= 0 || bSize <= 0) return false;
  const overlap = overlapLength(a, b);
  if (overlap >= Math.min(aSize, bSize) / 2) return true;
  const pair = perpendicular === 'y' ? [center(first).y, center(second).y] : [center(first).x, center(second).x];
  return Math.abs(pair[0] - pair[1]) <= ALIGN_TOLERANCE;
}

// Returns every candidate lying in the direction, best first: aligned before
// diagonal, then the score (axis distance plus twice the sideways drift), then
// document order for exact ties.
export function rankCandidates(current, candidates, direction, { allowOverlap = false } = {}) {
  const dir = DIRECTIONS[direction];
  const currentRect = rectOf(current);
  if (!dir || !currentRect) return [];
  const currentCenter = center(currentRect);
  const ranked = [];
  let index = 0;
  for (const candidate of candidates) {
    const rect = rectOf(candidate);
    if (!rect) { index += 1; continue; }
    const candidateCenter = center(rect);
    const progress = (candidateCenter[dir.axis] - currentCenter[dir.axis]) * dir.sign;
    if (progress <= 1) { index += 1; continue; }
    const distance = dir.sign > 0
      ? span(rect, dir.axis)[0] - span(currentRect, dir.axis)[1]
      : span(currentRect, dir.axis)[0] - span(rect, dir.axis)[1];
    if (!allowOverlap && distance < -ALIGN_TOLERANCE) { index += 1; continue; }
    const gap = Math.max(distance, 0);
    const drift = Math.abs(candidateCenter[dir.perpendicular] - currentCenter[dir.perpendicular]);
    ranked.push({
      element: candidate,
      rect,
      aligned: isAligned(currentRect, rect, dir.axis),
      distance: gap,
      drift,
      score: gap + 2 * drift,
      index,
    });
    index += 1;
  }
  ranked.sort((a, b) => {
    if (a.aligned !== b.aligned) return a.aligned ? -1 : 1;
    if (a.score !== b.score) return a.score - b.score;
    if (a.distance !== b.distance) return a.distance - b.distance;
    return a.index - b.index;
  });
  return ranked;
}

export function axisOf(direction) {
  return DIRECTIONS[direction]?.axis ?? null;
}

export function isVertical(direction) {
  return axisOf(direction) === 'y';
}
