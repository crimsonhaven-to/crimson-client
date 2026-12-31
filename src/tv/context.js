import { createContext, useContext, useEffect, useRef } from 'react';

export const TvContext = createContext(null);

export function useTvEnabled() {
  return useContext(TvContext)?.enabled ?? false;
}

export function useTvKeyHandler(handler, { enabled = true, layers = false } = {}) {
  const context = useContext(TvContext);
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });
  useEffect(() => {
    if (!context?.enabled || !enabled) return;
    const entry = { layers, handler: (event) => handlerRef.current?.(event) === true };
    return context.registerKeyHandler(entry);
  }, [context, enabled, layers]);
}

export function useTvLayer(ref, { onClose, active = true, autoFocus = true } = {}) {
  const context = useContext(TvContext);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const hasClose = typeof onClose === 'function';
  useEffect(() => {
    if (!context?.enabled || !active || !ref.current) return;
    return context.pushLayer({
      element: ref.current,
      onClose: hasClose ? () => closeRef.current?.() : null,
      autoFocus,
    });
  }, [context, active, autoFocus, hasClose, ref]);
}
