import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

import { TvContext } from './context';
import { useTvMode } from './mode';
import {
  closestRow,
  collectCandidates,
  createRowMemory,
  defaultInScope,
  findByTvId,
  focusElement,
  isEditable,
  isEligible,
  navigate as navigateSpatially,
  tvId,
} from './engine';

const ARROW_DIRECTIONS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const DEFAULT_FOCUS_TIMEOUT = 3000;
const PENDING_POLL_MS = 40;


function pageScope() {
  return document.querySelector('[data-tv-fullscreen]') ?? document.querySelector('[data-tv-page]') ?? document.body;
}

// Multi-line fields, selects and rich text editors keep the vertical arrows for themselves.
function ownsVerticalArrows(element) {
  return !!element.closest('textarea, select, [contenteditable]:not([contenteditable="false"])');
}

function rememberNeighbors(element) {
  const parent = element.parentElement;
  return {
    prev: element.previousElementSibling,
    next: element.nextElementSibling,
    parent: parent && parent !== document.body ? parent : null,
    rect: element.getBoundingClientRect(),
  };
}

// A removed card hands focus to whatever is still around its old spot, before the fallback to the scope default.
function nearestIn(container, rect) {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of collectCandidates(container)) {
    const r = candidate.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    const distance = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best;
}

export function TvFocusProvider({ children, focusTimeout = DEFAULT_FOCUS_TIMEOUT }) {
  const enabled = useTvMode();
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();

  const layersRef = useRef([]);
  const handlersRef = useRef(new Set());
  const routeMemoryRef = useRef(new Map());
  const [rowMemory] = useState(createRowMemory);
  const pendingRef = useRef(null);
  const pendingPollRef = useRef(0);
  const pendingDeadlineRef = useRef(0);
  const recoveryTimerRef = useRef(0);
  const pressedRef = useRef(new Set());
  const detachedRef = useRef(null);
  const activeRef = useRef(null);
  const stopgapRef = useRef(null);
  const neighborsRef = useRef({ prev: null, next: null, parent: null, rect: null });
  const selfFocusRef = useRef(false);
  const locationRef = useRef(location);

  const topLayer = useCallback(() => layersRef.current[layersRef.current.length - 1] ?? null, []);

  const clearPending = useCallback(() => {
    pendingRef.current = null;
    clearTimeout(pendingPollRef.current);
    clearTimeout(pendingDeadlineRef.current);
    pendingPollRef.current = 0;
    pendingDeadlineRef.current = 0;
  }, []);

  const focusFromEngine = useCallback((element) => {
    if (!element) return false;
    selfFocusRef.current = true;
    const ok = focusElement(element);
    selfFocusRef.current = false;
    if (ok) {
      activeRef.current = element;
      if (stopgapRef.current !== element) stopgapRef.current = null;
      neighborsRef.current = rememberNeighbors(element);
      const row = closestRow(element);
      if (row) rowMemory.remember(row, element);
      const key = locationRef.current?.key;
      const id = tvId(element);
      if (key && id) routeMemoryRef.current.set(key, id);
    }
    return ok;
  }, [rowMemory]);

  const runPending = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    const layer = topLayer();
    if (layer && pending.element !== layer.element) {
      clearPending();
      return;
    }
    const target = pending.id
      ? findByTvId(pending.element ?? document, pending.id)
      : defaultInScope(pending.element ?? pageScope());
    if (target) {
      focusFromEngine(target);
      clearPending();
      return;
    }
    if (!pending.stopgapDone) {
      pending.stopgapDone = true;
      const scope = pending.element ?? document;
      const active = document.activeElement;
      if (!active || active === document.body || !scope.contains(active)) {
        const stopgap = defaultInScope(scope);
        if (stopgap) {
          focusFromEngine(stopgap);
          if (!pending.element) stopgapRef.current = stopgap;
        }
      }
    }
    if (Date.now() >= pending.deadline) {
      const scopes = pending.element ? [pending.element] : [pageScope(), document];
      for (const scope of scopes) {
        const fallback = defaultInScope(scope, { onScreenOnly: true });
        if (fallback) {
          focusFromEngine(fallback);
          if (!pending.element && scope !== pageScope()) stopgapRef.current = fallback;
          break;
        }
      }
      clearPending();
    }
  }, [clearPending, focusFromEngine, topLayer]);

  const requestPending = useCallback((spec) => {
    clearPending();
    const timeout = spec.timeout ?? focusTimeout;
    pendingRef.current = { ...spec, timeout, deadline: Date.now() + timeout };
    runPending();
    if (!pendingRef.current) return;
    const poll = () => {
      if (!pendingRef.current) return;
      runPending();
      if (pendingRef.current) pendingPollRef.current = setTimeout(poll, PENDING_POLL_MS);
    };
    pendingPollRef.current = setTimeout(poll, PENDING_POLL_MS);
    pendingDeadlineRef.current = setTimeout(() => {
      if (!pendingRef.current) return;
      pendingRef.current.deadline = 0;
      runPending();
    }, timeout);
  }, [clearPending, focusTimeout, runPending]);

  const recoverFocus = useCallback(() => {
    const layer = topLayer();
    // A page change replaces the whole page scope at once, so its own default is a
    // better landing spot than the first control in the document frame.
    const scope = layer?.element ?? pageScope();
    const { prev, next, parent, rect } = neighborsRef.current;
    let target = null;
    for (const candidate of [next, prev]) {
      if (candidate?.isConnected && isEligible(candidate) && scope.contains(candidate)) { target = candidate; break; }
    }
    if (!target && parent?.isConnected && rect) target = nearestIn(parent, rect);
    if (!target) target = defaultInScope(scope);
    // The replacement content can still be loading. Keep the detached element as
    // the marker so the next DOM change retries instead of settling on the navbar.
    if (!target) return;
    focusFromEngine(target);
  }, [focusFromEngine, topLayer]);

  const handleMutations = useCallback(() => {
    if (pendingRef.current) {
      runPending();
      return;
    }
    const active = activeRef.current;
    // A page whose content arrived after the focus timeout still gets its own
    // default once it exists, unless the user has already moved away.
    if (!topLayer() && stopgapRef.current && stopgapRef.current === active && active.isConnected) {
      const pageDefault = defaultInScope(pageScope());
      if (pageDefault && pageDefault !== active) {
        focusFromEngine(pageDefault);
        return;
      }
    }
    if (!active || active.isConnected) return;
    if (recoveryTimerRef.current) return;
    recoveryTimerRef.current = setTimeout(() => {
      recoveryTimerRef.current = 0;
      if (activeRef.current !== active || active.isConnected) return;
      recoverFocus();
    }, 0);
  }, [focusFromEngine, recoverFocus, runPending, topLayer]);

  const moveFocus = useCallback((direction) => {
    clearPending();
    stopgapRef.current = null;
    const layer = topLayer();
    const scope = layer?.element ?? document.querySelector('[data-tv-fullscreen]') ?? document;
    let current = document.activeElement;
    const detached = detachedRef.current;
    detachedRef.current = null;
    if ((!current || current === document.body) && detached?.isConnected) current = detached;
    if (!current || current === document.body || !scope.contains(current)) {
      const fallback = defaultInScope(scope);
      if (fallback) focusFromEngine(fallback);
      return false;
    }
    const moved = navigateSpatially({
      direction: ARROW_DIRECTIONS[direction],
      scope,
      current,
      memory: rowMemory,
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });
    if (!moved) return false;
    focusFromEngine(moved);
    return true;
  }, [clearPending, focusFromEngine, rowMemory, topLayer]);

  const goBack = useCallback(() => {
    const layer = topLayer();
    if (layer?.onClose) {
      layer.onClose();
      return true;
    }
    const state = window.history.state;
    const index = state?.idx ?? 0;
    if (index > 0) {
      navigate(-1);
      return true;
    }
    const fallback = state?.tvBack;
    if (fallback && fallback !== `${locationRef.current?.pathname ?? ''}${locationRef.current?.search ?? ''}`) {
      navigate(fallback, { replace: true });
      return true;
    }
    if ((locationRef.current?.pathname ?? '/') !== '/') {
      navigate('/', { replace: true });
      return true;
    }
    // At the root nothing consumed the Back, so the native shell may finish.
    const exit = window.CrimsonNative?.tv?.exit;
    if (typeof exit === 'function') {
      Promise.resolve().then(exit).catch(() => {});
      return true;
    }
    return false;
  }, [navigate, topLayer]);

  const handleKeyDown = useCallback((event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    const isEnter = key === 'Enter';
    const isEscape = key === 'Escape';
    if ((isEnter || isEscape) && (event.repeat || pressedRef.current.has(key))) {
      event.preventDefault();
      return;
    }
    if (isEnter || isEscape) pressedRef.current.add(key);

    const target = event.target instanceof Element ? event.target : null;
    if (target && isEditable(target)) {
      if (isEscape) {
        event.preventDefault();
        detachedRef.current = target;
        target.blur();
        return;
      }
      if ((key !== 'ArrowUp' && key !== 'ArrowDown') || ownsVerticalArrows(target)) return;
      for (const entry of handlersRef.current) {
        if (entry.handler(event) === true || event.defaultPrevented) {
          event.preventDefault();
          return;
        }
      }
      event.preventDefault();
      moveFocus(key);
      return;
    }

    const layer = topLayer();
    if (layer && isEscape && layer.onClose) {
      event.preventDefault();
      layer.onClose();
      return;
    }

    for (const entry of handlersRef.current) {
      if (layer && !entry.layers) continue;
      if (entry.handler(event) === true || event.defaultPrevented) {
        event.preventDefault();
        return;
      }
    }

    if (ARROW_DIRECTIONS[key]) {
      event.preventDefault();
      moveFocus(key);
      return;
    }
    if (isEscape) {
      if (goBack()) event.preventDefault();
    }
  }, [goBack, moveFocus, topLayer]);

  const handleKeyUp = useCallback((event) => {
    pressedRef.current.delete(event.key);
  }, []);

  const handleFocusIn = useCallback((event) => {
    const element = event.target instanceof Element ? event.target : null;
    if (!element) return;
    activeRef.current = element;
    neighborsRef.current = rememberNeighbors(element);
    const row = closestRow(element);
    if (row) rowMemory.remember(row, element);
    const key = locationRef.current?.key;
    const id = tvId(element);
    if (key && id) routeMemoryRef.current.set(key, id);
    if (selfFocusRef.current) return;
    stopgapRef.current = null;
    detachedRef.current = null;
    clearPending();
  }, [clearPending, rowMemory]);

  const registerKeyHandler = useCallback((entry) => {
    handlersRef.current.add(entry);
    return () => { handlersRef.current.delete(entry); };
  }, []);

  const pushLayer = useCallback((entry) => {
    const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null;
    const record = {
      element: entry.element,
      onClose: entry.onClose ?? null,
      autoFocus: entry.autoFocus !== false,
      opener: focused,
      openerPrev: focused?.previousElementSibling ?? null,
      openerNext: focused?.nextElementSibling ?? null,
      openerParent: focused?.parentElement ?? null,
      openerRect: focused ? focused.getBoundingClientRect() : null,
      openerRow: focused?.closest('[data-tv-row]') ?? null,
    };
    layersRef.current.push(record);
    clearPending();
    if (record.autoFocus) {
      const target = defaultInScope(record.element);
      if (target) focusFromEngine(target);
      else requestPending({ element: record.element, timeout: 1200 });
    }
    return () => {
      const layers = layersRef.current;
      const index = layers.indexOf(record);
      if (index === -1) return;
      layers.splice(index, 1);
      if (pendingRef.current?.element === record.element) clearPending();
      if (record.opener?.isConnected && isEligible(record.opener)) {
        focusFromEngine(record.opener);
        return;
      }
      for (const candidate of [record.openerNext, record.openerPrev]) {
        if (candidate?.isConnected && isEligible(candidate)) {
          focusFromEngine(candidate);
          return;
        }
      }
      const near = record.openerParent?.isConnected ? collectCandidates(record.openerParent)[0] : null;
      const row = record.openerRow?.isConnected && record.openerRect ? nearestIn(record.openerRow, record.openerRect) : null;
      const around = record.openerRect ? nearestIn(pageScope(), record.openerRect) : null;
      const target = near ?? row ?? around ?? defaultInScope(topLayer()?.element ?? pageScope()) ?? defaultInScope(document);
      if (target) focusFromEngine(target);
    };
  }, [clearPending, focusFromEngine, requestPending, topLayer]);

  const liveRef = useRef(null);
  useEffect(() => {
    liveRef.current = { handleKeyDown, handleKeyUp, handleFocusIn, handleMutations };
  });

  useEffect(() => {
    if (!enabled) return;
    // Listeners stay put for the whole session, so route memory survives navigation when callbacks are rebuilt.
    const pressed = pressedRef.current;
    const handlers = handlersRef.current;
    const layers = layersRef.current;
    const routeMemory = routeMemoryRef.current;
    const onKeyDown = event => liveRef.current.handleKeyDown(event);
    const onKeyUp = event => liveRef.current.handleKeyUp(event);
    const onFocusIn = event => liveRef.current.handleFocusIn(event);
    const release = () => pressed.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('blur', release);
    const observer = new MutationObserver(() => liveRef.current.handleMutations());
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('blur', release);
      observer.disconnect();
      clearPending();
      clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = 0;
      pressed.clear();
      layers.length = 0;
      handlers.clear();
      routeMemory.clear();
      rowMemory.clear();
      activeRef.current = null;
      stopgapRef.current = null;
      detachedRef.current = null;
    };
  }, [enabled, clearPending, rowMemory]);

  useEffect(() => {
    if (!enabled) return;
    const key = location.key;
    locationRef.current = location;
    if (topLayer()) return;
    const remembered = navigationType === 'POP' ? routeMemoryRef.current.get(key) : null;
    requestPending({ id: remembered ?? null });
  }, [enabled, location, navigationType, requestPending, topLayer]);

  const value = useMemo(() => ({ enabled, registerKeyHandler, pushLayer }), [enabled, pushLayer, registerKeyHandler]);

  return <TvContext.Provider value={value}>{children}</TvContext.Provider>;
}
