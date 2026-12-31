import { axisOf, isVertical, normalizeRect, rankCandidates, rectOf, sameBand } from './geometry';

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[tabindex]',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="option"]',
  '[role="switch"]',
  '[role="checkbox"]',
].join(',');

export function isEditable(element) {
  if (!element || element.nodeType !== 1) return false;
  if (element.isContentEditable) return true;
  return Boolean(element.closest('input, textarea, select, [contenteditable="true"]'));
}

export function isEligible(element) {
  if (!element || element.nodeType !== 1 || !element.isConnected) return false;
  if (element.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
  if (element.matches(':disabled')) return false;
  if (element.getAttribute('aria-disabled') === 'true') return false;
  if (element.tabIndex < 0) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return false;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
  return true;
}

export function tvId(element) {
  if (!element || element.nodeType !== 1) return null;
  return element.dataset?.tvId || element.id || element.getAttribute('href') || null;
}

export function closestRow(element) {
  return element?.closest?.('[data-tv-row]') ?? null;
}

export function rowControls(row) {
  if (!row) return [];
  return [...row.querySelectorAll(FOCUSABLE_SELECTOR)].filter(element => isEligible(element) && closestRow(element) === row);
}

export function collectRows(scope) {
  if (!scope) return [];
  return [...scope.querySelectorAll('[data-tv-row]')].filter(row => rowControls(row).length > 0);
}

export function collectCandidates(scope) {
  if (!scope) return [];
  return [...scope.querySelectorAll(FOCUSABLE_SELECTOR)].filter(isEligible);
}

export function focusElement(element) {
  if (!element || typeof element.focus !== 'function') return false;
  element.focus({ preventScroll: true });
  try {
    element.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'instant' });
  } catch {
    try { element.scrollIntoView?.(); } catch { /* minimal engines reject any options */ }
  }
  return document.activeElement === element || element.contains(document.activeElement);
}

export function createRowMemory() {
  let remembered = new WeakMap();
  return {
    remember(row, element) {
      if (row && element) remembered.set(row, element);
    },
    recall(row) {
      return remembered.get(row) ?? null;
    },
    clear() {
      remembered = new WeakMap();
    },
  };
}

function horizontallyVisible(element, viewport) {
  const rect = rectOf(element);
  return rect.right > viewport.left && rect.left < viewport.right;
}

function viewportOf(viewport) {
  if (!viewport) return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  return { left: 0, top: 0, right: viewport.width, bottom: viewport.height };
}

function pickBest(current, candidates, direction, options) {
  if (!candidates.length) return null;
  const currentRect = rectOf(current);
  const same = candidates.filter(candidate => sameBand(currentRect, rectOf(candidate), axisOf(direction)));
  // Left and right never leave a row of cards for a different line.
  if (!same.length && !isVertical(direction)) return null;
  const pool = same.length ? same : candidates;
  return rankCandidates(current, pool, direction, options)[0]?.element ?? null;
}

// Vertical movement walks the rows in document order, which is their layout
// order, so a sticky bar or a scrolled-away row cannot jump the queue. The
// geometric pick stays as a fallback for layouts that break that order.
function pickNeighbourRow(current, scope, direction, viewport, memory) {
  const row = closestRow(current);
  const rows = collectRows(scope);
  const index = rows.indexOf(row);
  const step = direction === 'down' ? 1 : -1;
  for (let i = index + step; i >= 0 && i < rows.length; i += step) {
    const candidate = rows[i];
    const controls = rowControls(candidate).filter(element => horizontallyVisible(element, viewport));
    if (!controls.length) continue;
    const remembered = memory?.recall(candidate);
    if (remembered && remembered.isConnected && isEligible(remembered) && closestRow(remembered) === candidate) return remembered;
    const ranked = rankCandidates(current, controls, direction);
    if (ranked.length) return ranked[0].element;
    return closestByColumn(current, controls);
  }
  return pickRowByDistance(current, rows.filter(other => other !== row), direction, viewport, memory);
}

// A sticky bar above the current row can sit below it in raw coordinates.
function closestByColumn(current, controls) {
  const currentRect = rectOf(current);
  const centre = (currentRect.left + currentRect.right) / 2;
  let best = controls[0];
  let bestDrift = Infinity;
  for (const control of controls) {
    const rect = rectOf(control);
    const drift = Math.abs((rect.left + rect.right) / 2 - centre);
    if (drift < bestDrift) { bestDrift = drift; best = control; }
  }
  return best;
}

function pickRowByDistance(current, rows, direction, viewport, memory) {
  let winner = null;
  for (const row of rows) {
    const controls = rowControls(row).filter(element => horizontallyVisible(element, viewport));
    const ranked = rankCandidates(current, controls, direction);
    if (!ranked.length) continue;
    const nearest = ranked.reduce((best, entry) => (entry.distance < best.distance ? entry : best), ranked[0]);
    if (!winner || nearest.distance < winner.distance) winner = { row, distance: nearest.distance, entry: ranked[0] };
  }
  if (!winner) return null;
  const remembered = memory?.recall(winner.row);
  if (remembered && remembered.isConnected && isEligible(remembered) && closestRow(remembered) === winner.row) return remembered;
  return winner.entry.element;
}

// A marked row can hold several visual lines, such as a poster grid or wrapped
// chips. Controls on the same line overlap vertically; the first control that
// starts below the previous line's bottom proves the row wraps.
function rowHasMultipleLines(row) {
  const rects = rowControls(row).map(rectOf).filter(Boolean).sort((a, b) => a.top - b.top || a.left - b.left);
  if (rects.length < 2) return false;
  let lineBottom = rects[0].bottom;
  for (let i = 1; i < rects.length; i += 1) {
    const rect = rects[i];
    if (rect.top >= lineBottom - 1) return true;
    if (rect.bottom > lineBottom) lineBottom = rect.bottom;
  }
  return false;
}

export function navigate({ direction, scope, current, memory, viewport }) {
  if (!scope || !current || !axisOf(direction)) return null;
  const row = closestRow(current);
  if (row && !isVertical(direction)) {
    const controls = rowControls(row).filter(element => element !== current && scope.contains(element));
    // A card can stack its actions on different heights, so a row may have no
    // same-line neighbour even though it has a next control. Actions can also sit
    // on top of the card button, so overlap is allowed within a row.
    return pickBest(current, controls, direction, { allowOverlap: true })
      ?? rankCandidates(current, controls, direction)[0]?.element ?? null;
  }
  if (row) {
    if (isVertical(direction) && rowHasMultipleLines(row)) {
      const controls = rowControls(row).filter(element => element !== current && scope.contains(element));
      const within = rankCandidates(current, controls, direction)[0]?.element;
      if (within) return within;
    }
    const neighbour = pickNeighbourRow(current, scope, direction, viewportOf(viewport), memory);
    if (neighbour) return neighbour;
  }
  return pickBest(current, collectCandidates(scope).filter(element => element !== current), direction);
}

// Visible default: an explicit marker first, then anything on screen, then the
// first control in scope.
export function defaultInScope(scope, { onScreenOnly = false } = {}) {
  if (!scope) return null;
  const marked = scope.querySelector('[data-tv-default]');
  if (marked && isEligible(marked) && (!onScreenOnly || isOnScreen(marked))) return marked;
  const candidates = collectCandidates(scope);
  return candidates.find(isOnScreen) ?? (onScreenOnly ? null : candidates[0] ?? null);
}

export function isOnScreen(element) {
  const rect = normalizeRect(element.getBoundingClientRect());
  return rect.right > 0 && rect.bottom > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight;
}

export function findByTvId(scope, id) {
  if (!scope || !id) return null;
  return collectCandidates(scope).find(element => tvId(element) === id) ?? null;
}

export function rectOfElement(element) {
  return element ? rectOf(element) : null;
}
