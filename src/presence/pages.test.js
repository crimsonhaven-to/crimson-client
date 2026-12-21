import { describe, expect, it } from 'vitest';
import app from '../App.jsx?raw';
import { pageScene } from './pages';

describe('pageScene', () => {
  it('covers each signed-in route without publishing route parameters', () => {
    const routes = [...app.matchAll(/<Route path="([^"]+)"/g)].map((match) => match[1]);
    expect(routes).toContain('/live');
    const missing = pageScene('/does-not-exist');
    for (const route of routes) {
      if (route === '*') continue;
      const path = route.replace(/:\w+\??/g, 'private-value');
      const scene = pageScene(path);
      expect(scene, route).not.toEqual(missing);
      expect(JSON.stringify(scene), route).not.toContain('private-value');
    }
  });

  it('handles optional parameters, trailing slashes and old bookmarks', () => {
    expect(pageScene('/messages')).toEqual(pageScene('/messages/123'));
    expect(pageScene('/read/15')).toEqual(pageScene('/read/15/ch-1'));
    expect(pageScene('/watch/6')).toEqual(pageScene('/watch/6/2/1'));
    expect(pageScene('/favorites/')).toEqual(pageScene('/watchlists'));
    expect(pageScene('/catalogue')).toEqual(pageScene('/anime'));
  });
});
