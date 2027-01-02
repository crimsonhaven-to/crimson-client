import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CrimsonPlayer from './CrimsonPlayer';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const picker = vi.fn();
const playDirect = vi.fn();
let host, root;

beforeEach(() => {
  host = document.createElement('div');
  root = createRoot(host);
  vi.stubGlobal('CrimsonNative', { platform: 'ios', media: { playDirect } });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  HTMLVideoElement.prototype.webkitShowPlaybackTargetPicker = picker;
});

afterEach(() => {
  act(() => root.unmount());
  delete HTMLVideoElement.prototype.webkitShowPlaybackTargetPicker;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const button = () => host.querySelector('[aria-label="AirPlay"]');

it('routes the current HLS video and retries through the proxy on a direct error', () => {
  const url = 'https://cdn.example/video.m3u8';
  const fatal = vi.fn();
  act(() => root.render(<CrimsonPlayer src={url} autoPlay={false} onFatalError={fatal} />));
  const video = host.querySelector('video');
  expect(playDirect).toHaveBeenCalledWith(video, url);
  act(() => button().click());
  expect(picker.mock.instances[0]).toBe(video);
  act(() => video.dispatchEvent(new Event('error')));
  expect(fatal).not.toHaveBeenCalled();
  expect(button()).toBeNull();
  expect(video.src).toBe(url);
});

it('offers AirPlay for direct HTTPS files and hides it for local video', () => {
  act(() => root.render(<CrimsonPlayer src="https://cdn.example/movie.mp4" autoPlay={false} />));
  expect(button()).not.toBeNull();
  act(() => root.render(<CrimsonPlayer src="blob:offline" autoPlay={false} />));
  expect(button()).toBeNull();
});
