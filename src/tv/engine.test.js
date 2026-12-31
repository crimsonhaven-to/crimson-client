import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { collectRows, createRowMemory, defaultInScope, findByTvId, navigate, rowControls } from './engine';

function place(element, left, top, width = 100, height = 100) {
  element.getBoundingClientRect = () => ({
    left, top, right: left + width, bottom: top + height, width, height, x: left, y: top,
  });
  return element;
}

function card(row, id, left, top) {
  const button = document.createElement('button');
  button.dataset.tvId = id;
  button.textContent = id;
  place(button, left, top, 100, 150);
  row.append(button);
  return button;
}

describe('spatial navigation with fixed rectangles', () => {
  let scope;
  let rows;

  beforeEach(() => {
    document.body.innerHTML = '<div id="scope"></div>';
    scope = document.getElementById('scope');
    rows = [0, 1, 2].map(index => {
      const row = document.createElement('div');
      row.dataset.tvRow = 'cards';
      row.id = `row-${index}`;
      scope.append(row);
      for (let column = 0; column < 4; column += 1) {
        card(row, `r${index}c${column}`, column * 120, 200 + index * 180);
      }
      return row;
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('moves along a row and stops at both ends', () => {
    const first = rows[0].children[0];
    const right = navigate({ direction: 'right', scope, current: first, memory: createRowMemory() });
    expect(right).toBe(rows[0].children[1]);
    const end = rows[0].children[3];
    expect(navigate({ direction: 'right', scope, current: end, memory: createRowMemory() })).toBeNull();
    expect(navigate({ direction: 'left', scope, current: first, memory: createRowMemory() })).toBeNull();
  });

  it('never leaves the row sideways for a card further right on another line', () => {
    card(rows[1], 'stray', 700, 380);
    expect(navigate({ direction: 'right', scope, current: rows[0].children[3], memory: createRowMemory() })).toBeNull();
  });

  it('moves to an action overlaid on the same card and back', () => {
    document.body.innerHTML = '<div id="row" data-tv-row="cards"></div>';
    const row = document.getElementById('row');
    const main = card(row, 'main', 0, 200);
    place(main, 0, 200, 300, 150);
    const action = card(row, 'remove', 260, 210);
    place(action, 260, 210, 30, 30);
    expect(navigate({ direction: 'right', scope: row, current: main, memory: createRowMemory() })).toBe(action);
    expect(navigate({ direction: 'left', scope: row, current: action, memory: createRowMemory() })).toBe(main);
  });

  it('goes down to the nearest row and back up', () => {
    const memory = createRowMemory();
    const down = navigate({ direction: 'down', scope, current: rows[0].children[2], memory });
    expect(down).toBe(rows[1].children[2]);
    const up = navigate({ direction: 'up', scope, current: down, memory });
    expect(up).toBe(rows[0].children[2]);
  });

  it('restores the remembered card of a row from another column', () => {
    const memory = createRowMemory();
    const target = rows[1].children[1];
    memory.remember(rows[1], target);
    const down = navigate({ direction: 'down', scope, current: rows[0].children[3], memory });
    expect(down).toBe(target);
  });

  it('forgets a remembered card that has been removed', () => {
    const memory = createRowMemory();
    const target = rows[1].children[1];
    memory.remember(rows[1], target);
    target.remove();
    const down = navigate({ direction: 'down', scope, current: rows[0].children[3], memory });
    expect(down).toBe(rows[1].children[2]);
  });

  it('skips rows whose cards are off screen', () => {
    const hidden = rows[2];
    for (const button of rowControls(hidden)) place(button, 9000, 560, 100, 150);
    const down = navigate({ direction: 'down', scope, current: rows[1].children[0], memory: createRowMemory(), viewport: { width: 1024, height: 768 } });
    expect(down).toBeNull();
  });

  it('walks into a scrolled-away row above instead of the sticky bar', () => {
    document.body.innerHTML = '<div id="scope"></div>';
    const scope2 = document.getElementById('scope');
    const sticky = document.createElement('div');
    sticky.dataset.tvRow = 'nav';
    card(sticky, 'logo', 0, 0);
    const above = document.createElement('div');
    above.dataset.tvRow = 'cards';
    card(above, 'above-1', 120, -300);
    const here = document.createElement('div');
    here.dataset.tvRow = 'cards';
    const current = card(here, 'here-1', 120, 200);
    scope2.append(sticky, above, here);
    expect(navigate({ direction: 'up', scope: scope2, current, memory: createRowMemory() }).dataset.tvId).toBe('above-1');
    expect(navigate({ direction: 'up', scope: scope2, current: above.firstChild, memory: createRowMemory() }).dataset.tvId).toBe('logo');
  });

  it('moves through the lines of a wrapped grid before leaving it', () => {
    document.body.innerHTML = '<div id="scope"></div>';
    const scope2 = document.getElementById('scope');
    const grid = document.createElement('div');
    grid.dataset.tvRow = 'cards';
    card(grid, 'g00', 0, 0);
    card(grid, 'g01', 120, 0);
    card(grid, 'g10', 0, 180);
    card(grid, 'g11', 120, 180);
    const below = document.createElement('div');
    below.dataset.tvRow = 'cards';
    card(below, 'below-0', 0, 420);
    card(below, 'below-1', 120, 420);
    scope2.append(grid, below);

    const memory = createRowMemory();
    const secondLine = navigate({ direction: 'down', scope: scope2, current: grid.children[1], memory });
    expect(secondLine.dataset.tvId).toBe('g11');
    const nextRow = navigate({ direction: 'down', scope: scope2, current: secondLine, memory });
    expect(nextRow.dataset.tvId).toBe('below-1');
    const back = navigate({ direction: 'up', scope: scope2, current: nextRow, memory });
    expect(back.dataset.tvId).toBe('g11');
  });

  it('collects only rows with eligible controls', () => {
    const empty = document.createElement('div');
    empty.dataset.tvRow = 'cards';
    scope.append(empty);
    expect(collectRows(scope)).toHaveLength(3);
  });
});

describe('defaults and ids', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('prefers the marked default, then an on-screen control', () => {
    document.body.innerHTML = '<div id="scope"><button id="one">one</button><button id="two" data-tv-default>two</button></div>';
    const scope = document.getElementById('scope');
    place(scope.querySelector('#one'), 0, 0, 50, 50);
    place(scope.querySelector('#two'), 100, 0, 50, 50);
    expect(defaultInScope(scope).id).toBe('two');
  });

  it('finds a card again by its tv id', () => {
    document.body.innerHTML = '<div id="scope"><button data-tv-id="show-7">seven</button></div>';
    const scope = document.getElementById('scope');
    place(scope.querySelector('button'), 0, 0, 50, 50);
    expect(findByTvId(scope, 'show-7').dataset.tvId).toBe('show-7');
    expect(findByTvId(scope, 'show-8')).toBeNull();
  });
});
