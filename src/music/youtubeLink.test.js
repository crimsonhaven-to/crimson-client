import { describe, expect, it } from 'vitest';

import { isGeneratedYoutubeLink, parseYoutubeLimit } from './youtubeLink';

describe('isGeneratedYoutubeLink', () => {
  it('detects RD playlists on youtube.com and www.youtube.com', () => {
    expect(isGeneratedYoutubeLink('https://www.youtube.com/playlist?list=RDCLAK5uy_abc123')).toBe(true);
    expect(isGeneratedYoutubeLink('https://youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ')).toBe(true);
    expect(isGeneratedYoutubeLink('  https://www.youtube.com/watch?v=abc&list=RDMM  ')).toBe(true);
  });

  it('returns false for normal user playlists', () => {
    expect(isGeneratedYoutubeLink('https://www.youtube.com/playlist?list=PL1234567890')).toBe(false);
    expect(isGeneratedYoutubeLink('https://youtube.com/watch?v=abc&list=OLAK5uy_xyz')).toBe(false);
  });

  it('detects start_radio=1 links', () => {
    expect(isGeneratedYoutubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&start_radio=1')).toBe(true);
    expect(isGeneratedYoutubeLink('https://youtu.be/dQw4w9WgXcQ?start_radio=1')).toBe(true);
    expect(isGeneratedYoutubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&start_radio=0')).toBe(false);
  });

  it('supports music.youtube.com links', () => {
    expect(isGeneratedYoutubeLink('https://music.youtube.com/playlist?list=RDAMVMabc123')).toBe(true);
    expect(isGeneratedYoutubeLink('https://music.youtube.com/watch?v=abc&start_radio=1')).toBe(true);
    expect(isGeneratedYoutubeLink('https://music.youtube.com/playlist?list=PLabcdef')).toBe(false);
  });

  it('handles youtu.be links with and without a list parameter', () => {
    expect(isGeneratedYoutubeLink('https://youtu.be/dQw4w9WgXcQ')).toBe(false);
    expect(isGeneratedYoutubeLink('https://www.youtu.be/dQw4w9WgXcQ')).toBe(false);
    expect(isGeneratedYoutubeLink('https://youtu.be/dQw4w9WgXcQ?list=RDdQw4w9WgXcQ')).toBe(true);
    expect(isGeneratedYoutubeLink('https://youtu.be/dQw4w9WgXcQ?list=PL12345')).toBe(false);
  });

  it('ignores non-YouTube hosts, junk, and empty values without throwing', () => {
    expect(isGeneratedYoutubeLink('https://open.spotify.com/playlist/37i9dQZF1DXc?list=RD123')).toBe(false);
    expect(isGeneratedYoutubeLink('https://notyoutube.com/playlist?list=RD123')).toBe(false);
    expect(isGeneratedYoutubeLink('https://evil-youtu.be/abc?start_radio=1')).toBe(false);
    expect(isGeneratedYoutubeLink('not a url at all')).toBe(false);
    expect(isGeneratedYoutubeLink('youtube.com/playlist?list=RD123')).toBe(false);
    expect(isGeneratedYoutubeLink('')).toBe(false);
    expect(isGeneratedYoutubeLink('   ')).toBe(false);
    expect(isGeneratedYoutubeLink(null)).toBe(false);
    expect(isGeneratedYoutubeLink(undefined)).toBe(false);
    expect(isGeneratedYoutubeLink(42)).toBe(false);
  });
});

describe('parseYoutubeLimit', () => {
  it('accepts integers from 1 to 50 and rejects anything else', () => {
    expect(parseYoutubeLimit('1')).toBe(1);
    expect(parseYoutubeLimit('25')).toBe(25);
    expect(parseYoutubeLimit('50')).toBe(50);
    expect(parseYoutubeLimit('0')).toBeNull();
    expect(parseYoutubeLimit('51')).toBeNull();
    expect(parseYoutubeLimit('-5')).toBeNull();
    expect(parseYoutubeLimit('12.5')).toBeNull();
    expect(parseYoutubeLimit('')).toBeNull();
    expect(parseYoutubeLimit('abc')).toBeNull();
  });
});
