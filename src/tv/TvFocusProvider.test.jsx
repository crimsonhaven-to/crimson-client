import { useEffect, useRef, useState } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useTvLayer } from './context';
import { TvFocusProvider } from './TvFocusProvider';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const RECTS = {
  logo: [0, 0, 120, 40],
  navHome: [140, 0, 100, 40],
  navAnime: [250, 0, 100, 40],
  c1: [20, 200, 100, 150],
  c2: [140, 200, 100, 150],
  c3: [260, 200, 100, 150],
  d1: [20, 420, 100, 150],
  d2: [140, 420, 100, 150],
  opener: [380, 0, 100, 40],
  layerNext: [300, 300, 120, 50],
  layerOther: [440, 300, 120, 50],
  layerConfirm: [300, 460, 120, 50],
  query: [20, 80, 300, 40],
  play: [20, 200, 120, 50],
};

function place(element) {
  const box = RECTS[element.dataset.tvId];
  if (!box) return;
  const [left, top, width, height] = box;
  element.getBoundingClientRect = () => ({
    left, top, right: left + width, bottom: top + height, width, height, x: left, y: top,
  });
}

// React effects run child first, so this lands before the provider's own effect reads the layout.
function useLayout() {
  useEffect(() => {
    for (const element of document.querySelectorAll('[data-tv-id]')) place(element);
  });
}

function Navbar() {
  return (
    <nav data-tv-row="nav">
      <a href="#home" data-tv-id="logo">logo</a>
      <button data-tv-id="navHome">Home</button>
      <button data-tv-id="navAnime">Anime</button>
    </nav>
  );
}

function Home({ items = ['c1', 'c2', 'c3'], onPick }) {
  const navigate = useNavigate();
  useLayout();
  return (
    <div data-tv-page>
      <div data-tv-row="cards">
        {items.map(id => <button key={id} data-tv-id={id} onClick={() => onPick ? onPick(id) : navigate(`/detail/${id}`)}>{id}</button>)}
      </div>
      <div data-tv-row="cards">
        <button data-tv-id="d1">d1</button>
        <button data-tv-id="d2">d2</button>
      </div>
    </div>
  );
}

function Detail() {
  const navigate = useNavigate();
  useLayout();
  return (
    <div data-tv-page>
      <button data-tv-id="play" data-tv-default onClick={() => {}}>Play</button>
      <button data-tv-id="back" onClick={() => navigate(-1)}>Back</button>
    </div>
  );
}

function Delayed({ delay = 60 }) {
  const [ready, setReady] = useState(false);
  useLayout();
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div data-tv-page>
      {ready
        ? <button data-tv-id="play" data-tv-default>Play</button>
        : <p>Loading</p>}
    </div>
  );
}

let root;
let host;

async function mount(element) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(element); });
}

async function waitFor(predicate, timeout = 800) {
  const started = Date.now();
  for (;;) {
    if (predicate()) return;
    if (Date.now() - started > timeout) throw new Error(`timed out waiting for focus, active=${activeId()}`);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
  }
}

function release(key, target = document.activeElement) {
  act(() => { (target ?? window).dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true })); });
}

function press(key, { target = document.activeElement, repeat = false, hold = false } = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, repeat });
  act(() => { (target ?? window).dispatchEvent(event); });
  if (!hold) release(key);
  return event;
}

const activeId = () => document.activeElement?.dataset?.tvId ?? null;

beforeEach(() => {
  window.localStorage.setItem('crimson:tv', '1');
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  host?.remove();
  host = null;
  window.localStorage.clear();
  delete document.documentElement.dataset.tv;
});

function app(routes, initial = '/') {
  return (
    <MemoryRouter initialEntries={[initial]}>
      <TvFocusProvider focusTimeout={150}>
        <Navbar />
        <Routes>{routes}</Routes>
      </TvFocusProvider>
    </MemoryRouter>
  );
}

describe('TvFocusProvider', () => {
  it('focuses the first card of the first row on load and moves with the arrows', async () => {
    await mount(app(<Route path="/" element={<Home />} />));
    await waitFor(() => activeId() === 'c1');

    press('ArrowRight');
    expect(activeId()).toBe('c2');
    press('ArrowDown');
    expect(activeId()).toBe('d2');
    press('ArrowUp');
    expect(activeId()).toBe('c2');
    press('ArrowDown');
    press('ArrowUp');
    expect(activeId()).toBe('c2');
    press('ArrowLeft');
    press('ArrowLeft');
    expect(activeId()).toBe('c1');
    expect(press('ArrowLeft').defaultPrevented).toBe(true);
  });

  it('waits for delayed content and focuses its default once it mounts', async () => {
    await mount(app(<Route path="/" element={<Delayed />} />));
    await waitFor(() => activeId() === 'logo');
    await waitFor(() => activeId() === 'play');
  });

  it('lands on a page default that arrives after the focus timeout', async () => {
    await mount(app(<Route path="/" element={<Delayed delay={300} />} />));
    await waitFor(() => activeId() === 'logo');
    await waitFor(() => activeId() === 'play', 1000);
  });

  it('does not steal focus when the user already moved while content loaded', async () => {
    await mount(app(<Route path="/" element={<Delayed />} />));
    await waitFor(() => activeId() === 'logo');
    act(() => { document.querySelector('[data-tv-id="navAnime"]').focus(); });
    expect(activeId()).toBe('navAnime');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 120)); });
    expect(activeId()).toBe('navAnime');
  });

  it('recovers to the next sibling when the focused card is removed', async () => {
    function Live() {
      const [items, update] = useState(['c1', 'c2', 'c3']);
      return (
        <>
          <Home items={items} onPick={() => {}} />
          <button data-tv-id="drop" onClick={() => update(['c1', 'c3'])}>drop</button>
        </>
      );
    }
    await mount(app(<Route path="/" element={<Live />} />));
    await waitFor(() => activeId() === 'c1');
    press('ArrowRight');
    expect(activeId()).toBe('c2');
    act(() => { document.querySelector('[data-tv-id="drop"]').click(); });
    await waitFor(() => activeId() === 'c3');
  });

  it('leaves text fields alone and returns to spatial navigation on Escape', async () => {
    function Search() {
      useLayout();
      return (
        <div data-tv-page>
          <input data-tv-id="query" aria-label="Search" />
          <div data-tv-row="cards"><button data-tv-id="c1">c1</button></div>
        </div>
      );
    }
    await mount(app(<Route path="/" element={<Search />} />));
    await waitFor(() => activeId() === 'query');
    expect(press('ArrowRight').defaultPrevented).toBe(false);
    expect(press('Enter').defaultPrevented).toBe(false);
    expect(press('Escape').defaultPrevented).toBe(true);
    expect(activeId()).toBeNull();
    press('ArrowDown');
    expect(activeId()).toBe('c1');
  });

  it('leaves a single-line field on a vertical arrow and keeps multi-line fields', async () => {
    function Form() {
      useLayout();
      return (
        <div data-tv-page>
          <input data-tv-id="query" aria-label="Search" />
          <textarea data-tv-id="notes" aria-label="Notes" />
          <div data-tv-row="cards"><button data-tv-id="c1">c1</button></div>
        </div>
      );
    }
    await mount(app(<Route path="/" element={<Form />} />));
    await waitFor(() => activeId() === 'query');
    press('ArrowDown');
    expect(activeId()).toBe('c1');
    act(() => { document.querySelector('[data-tv-id="notes"]').focus(); });
    expect(press('ArrowDown').defaultPrevented).toBe(false);
    expect(activeId()).toBe('notes');
  });

  it('cancels a pending focus when the user presses an arrow first', async () => {
    await mount(app(<Route path="/" element={<Delayed />} />));
    await waitFor(() => activeId() === 'logo');
    press('ArrowLeft');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 120)); });
    expect(activeId()).toBe('logo');
  });

  it('ignores a held Enter until it is released', async () => {
    function Action() {
      useLayout();
      return (
        <div data-tv-page>
          <button data-tv-id="c1" data-tv-default>Go</button>
        </div>
      );
    }
    await mount(app(<Route path="/" element={<Action />} />));
    await waitFor(() => activeId() === 'c1');
    expect(press('Enter', { hold: true }).defaultPrevented).toBe(false);
    expect(press('Enter', { repeat: true, hold: true }).defaultPrevented).toBe(true);
    expect(press('Enter', { hold: true }).defaultPrevented).toBe(true);
    release('Enter');
    expect(press('Enter', { hold: true }).defaultPrevented).toBe(false);
    release('Enter');
  });

  it('contains focus in a layer, closes one layer per Escape and restores the opener', async () => {
    function Layers() {
      const [open, setOpen] = useState(null);
      const first = useRef(null);
      const second = useRef(null);
      useTvLayer(first, { onClose: () => setOpen(null), active: open !== null });
      useTvLayer(second, { onClose: () => setOpen('first'), active: open === 'second' });
      useLayout();
      return (
        <div data-tv-page>
          <button data-tv-id="opener" onClick={() => setOpen('first')}>Open</button>
          <div data-tv-row="cards"><button data-tv-id="c1">c1</button></div>
          {open && (
            <div ref={first} role="dialog" aria-label="first">
              <button data-tv-id="layerNext" onClick={() => setOpen('second')}>Next</button>
              <button data-tv-id="layerOther">Other</button>
            </div>
          )}
          {open === 'second' && (
            <div ref={second} role="dialog" aria-label="second">
              <button data-tv-id="layerConfirm">Confirm</button>
            </div>
          )}
        </div>
      );
    }
    await mount(app(<Route path="/" element={<Layers />} />));
    await waitFor(() => activeId() === 'opener');
    press('ArrowDown');
    expect(activeId()).toBe('c1');
    act(() => { document.querySelector('[data-tv-id="opener"]').focus(); });
    expect(activeId()).toBe('opener');

    act(() => { document.activeElement.click(); });
    await waitFor(() => activeId() === 'layerNext');

    press('ArrowDown');
    expect(activeId()).toBe('layerNext');

    act(() => { document.activeElement.click(); });
    await waitFor(() => activeId() === 'layerConfirm');

    press('Escape');
    await waitFor(() => activeId() === 'layerNext');

    press('Escape');
    await waitFor(() => activeId() === 'opener');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('restores the remembered card when a popped route returns', async () => {
    await mount(app(
      <>
        <Route path="/" element={<Home />} />
        <Route path="/detail/:id" element={<Detail />} />
      </>,
    ));
    await waitFor(() => activeId() === 'c1');
    press('ArrowRight');
    expect(activeId()).toBe('c2');

    act(() => { document.activeElement.click(); });
    await waitFor(() => activeId() === 'play');

    act(() => { document.querySelector('[data-tv-id="back"]').click(); });
    await waitFor(() => activeId() === 'c2');
  });

  it('returns home on Escape when there is no history to go back to', async () => {
    await mount(app(
      <>
        <Route path="/" element={<Home />} />
        <Route path="/detail/:id" element={<Detail />} />
      </>,
      '/detail/1',
    ));
    await waitFor(() => activeId() === 'play');
    const event = press('Escape');
    expect(event.defaultPrevented).toBe(true);
    await waitFor(() => activeId() === 'c1');
  });

  it('asks the native shell to exit when Back arrives at the root', async () => {
    let exited = 0;
    window.CrimsonNative = { platform: 'androidtv', contractVersion: 2, tv: { exit: () => { exited += 1; return Promise.resolve(); } } };
    try {
      await mount(app(<Route path="/" element={<Home />} />));
      await waitFor(() => activeId() === 'c1');
      expect(press('Escape').defaultPrevented).toBe(true);
      await act(async () => { await Promise.resolve(); });
      expect(exited).toBe(1);
    } finally {
      delete window.CrimsonNative;
    }
  });

  it('keeps focus inside an open layer when the route changes behind it', async () => {
    function BackgroundNav({ onOpen }) {
      const navigate = useNavigate();
      useLayout();
      return (
        <div data-tv-page>
          <button data-tv-id="c1" onClick={onOpen}>Open</button>
          <button data-tv-id="c2" onClick={() => navigate('/other')}>Go</button>
        </div>
      );
    }
    function Overlay() {
      const ref = useRef(null);
      useLayout();
      useTvLayer(ref, { onClose: () => {} });
      return (
        <div ref={ref} role="dialog">
          <button data-tv-id="layerNext" data-tv-default>Next</button>
        </div>
      );
    }
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <MemoryRouter initialEntries={['/']}>
          <TvFocusProvider focusTimeout={120}>
            <Navbar />
            {open && <Overlay />}
            <Routes>
              <Route path="/" element={<BackgroundNav onOpen={() => setOpen(true)} />} />
              <Route path="/other" element={<Detail />} />
            </Routes>
          </TvFocusProvider>
        </MemoryRouter>
      );
    }
    await mount(<Host />);
    await waitFor(() => activeId() === 'c1');
    act(() => { document.querySelector('[data-tv-id="c1"]').click(); });
    await waitFor(() => activeId() === 'layerNext');
    act(() => { document.querySelector('[data-tv-id="c2"]').click(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); });
    expect(activeId()).toBe('layerNext');
  });
});
