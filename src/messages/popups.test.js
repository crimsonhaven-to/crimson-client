import { describe, expect, it } from 'vitest';

import { openRoomIdOf, popupsFor } from './popups';

const msg = (id, room, extra = {}) => ({ id, room_id: room, title: `Room ${room}`, text: `m${id}`, ...extra });

describe('popupsFor', () => {
  it('makes one popup per chat, for its newest message', () => {
    const popups = popupsFor([msg(1, 3), msg(2, 4), msg(3, 3)], { openRoomId: null, previews: true });
    expect(popups.map((p) => [p.id, p.text, p.route, p.tag])).toEqual([
      [3, 'm3', '/messages/3', 'crimson-room-3'],
      [2, 'm2', '/messages/4', 'crimson-room-4'],
    ]);
  });

  it('skips the chat on screen', () => {
    expect(popupsFor([msg(1, 3), msg(2, 4)], { openRoomId: '3', previews: true }).map((p) => p.id)).toEqual([2]);
  });

  it('hides the text without previews', () => {
    expect(popupsFor([msg(1, 3)], { openRoomId: null, previews: false })[0]).toMatchObject({ title: 'Room 3', text: 'New message' });
  });
});

describe('openRoomIdOf', () => {
  it('reads the chat from the path', () => {
    expect(openRoomIdOf('/messages/12')).toBe('12');
    expect(openRoomIdOf('/messages')).toBeNull();
    expect(openRoomIdOf('/anime/12')).toBeNull();
  });
});
