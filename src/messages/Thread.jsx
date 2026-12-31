// One open chat. Mounted with key={room.id}, so switching chats starts clean
// instead of carrying the last chat's messages and read marker over.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Lock, LockOpen, Send, Settings2 } from 'lucide-react';

import Avatar from '../Avatar';
import { messagesApi } from './api';
import { formatWhen, memberName, otherMembers, roomSubtitle, roomTitle } from './format';
import MessageCard from './MessageCard';
import { useVisiblePoll } from './poll';
import { changedKeys, openForDisplay, rememberKeys, sendSealed } from './sealed';
import { refreshUnread } from './unread';

const PAGE = 50;
const POLL_MS = 4000;
// Within this of the bottom counts as reading the newest, so new messages scroll in.
const NEAR_BOTTOM_PX = 120;
// A gap this long between two messages gets a time stamp between them.
const STAMP_GAP_MS = 10 * 60 * 1000;

function Bubble({ m }) {
  if (m.sealed === 'unreadable') {
    return <p className="italic opacity-70">This message was not sent to your current key, so it cannot be read here.</p>;
  }
  return (
    <>
      {m.attachment && <MessageCard card={m.attachment} />}
      {m.body && <p className="whitespace-pre-wrap wrap-anywhere">{m.body}</p>}
      {m.sealed === 'plain' && (
        <p className="flex items-center gap-1 text-[10px] font-bold opacity-60" title="Sent before chats were end-to-end encrypted">
          <LockOpen className="w-3 h-3" /> Not encrypted
        </p>
      )}
    </>
  );
}

// Who cannot be written to yet, and whose key changed since you last chatted.
function KeyNotices({ roomId }) {
  const [members, setMembers] = useState(null);
  const [changed, setChanged] = useState([]);

  useEffect(() => {
    let live = true;
    messagesApi.roomKeys(roomId).then((list) => {
      if (!live) return;
      setMembers(list);
      const moved = changedKeys(list);
      setChanged(moved);
      if (!moved.length) rememberKeys(list);
    }, () => {});
    return () => { live = false; };
  }, [roomId]);

  const waiting = (members || []).filter((m) => !m.key_id).map((m) => `@${m.handle}`);
  if (!waiting.length && !changed.length) return null;
  return (
    <div className="px-4 py-2.5 space-y-1.5 border-b border-crimson-900/40 bg-amber-500/5 text-xs text-amber-300">
      {waiting.length > 0 && (
        <p>{waiting.join(', ')} {waiting.length === 1 ? 'has' : 'have'} not set up encrypted messages yet, so nothing can be sent here until they sign in again.</p>
      )}
      {changed.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3">
          <span>
            {changed.map((h) => `@${h}`).join(', ')} got a new security code. That happens when someone resets their key;
            if you did not expect it, compare codes with them in chat settings.
          </span>
          <button onClick={() => { rememberKeys(members); setChanged([]); }}
            className="font-black uppercase tracking-widest text-[10px] text-amber-200 hover:text-white">
            Got it
          </button>
        </p>
      )}
    </div>
  );
}

export default function Thread({ room, me, onRead, onSent, onOpenSettings }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);
  const atBottom = useRef(true);
  const restoreFrom = useRef(null);
  const readUpTo = useRef(0);

  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  const open = useCallback((page) => Promise.all(page.map((m) => openForDisplay(room.id, m))), [room.id]);

  const append = (incoming) => setMessages((prev) => {
    const seen = new Set(prev.map((m) => m.id));
    const fresh = incoming.filter((m) => !seen.has(m.id));
    return fresh.length ? [...prev, ...fresh] : prev;
  });

  useEffect(() => {
    let live = true;
    messagesApi.messages(room.id, { limit: PAGE }).then(open).then(
      (page) => {
        if (!live) return;
        setMessages(page);
        setHasOlder(page.length === PAGE);
      },
      (err) => { if (live) setError(err.message); },
    ).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [room.id, open]);

  useVisiblePoll(() => {
    if (loading) return;
    messagesApi.messages(room.id, { after: lastId }).then(open).then(append, () => {});
  }, POLL_MS);

  // Older messages go in above, so the scroll keeps its place instead of jumping
  // to whatever now sits at the old offset.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (restoreFrom.current !== null) {
      el.scrollTop += el.scrollHeight - restoreFrom.current;
      restoreFrom.current = null;
    } else if (atBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (!lastId || lastId <= readUpTo.current || document.visibilityState !== 'visible') return;
    readUpTo.current = lastId;
    messagesApi.markRead(room.id, lastId).then(() => {
      refreshUnread();
      onRead(room.id);
    }, () => {});
  }, [lastId, room.id, onRead]);

  const onScroll = () => {
    const el = scrollRef.current;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  const loadOlder = async () => {
    setLoadingOlder(true);
    try {
      const page = await open(await messagesApi.messages(room.id, { before: messages[0].id, limit: PAGE }));
      restoreFrom.current = scrollRef.current.scrollHeight;
      setHasOlder(page.length === PAGE);
      setMessages((prev) => [...page, ...prev]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      const message = await sendSealed(room.id, { body: text, attachment: null });
      atBottom.current = true;
      append([message]);
      setDraft('');
      onSent();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    send();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const [other] = room.kind === 'direct' ? otherMembers(room, me) : [];

  return (
    <div className="h-full flex flex-col bg-crimson-950/30 border border-crimson-900/40 rounded-3xl overflow-hidden">
      <div data-tv-row="thread-header" className="flex items-center gap-3 px-3 sm:px-5 py-3 border-b border-crimson-900/40 flex-shrink-0">
        <Link to="/messages" aria-label="All chats" data-tv-id="thread-back"
          className="lg:hidden p-2 rounded-xl text-crimson-400 hover:text-crimson-100 hover:bg-crimson-900/40">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        {other && <Avatar url={other.avatar_url} name={memberName(other)} className="w-9 h-9 text-sm" />}
        <div className="min-w-0 flex-1">
          <h2 className="font-black text-crimson-50 truncate">{roomTitle(room, me)}</h2>
          <p className="flex items-center gap-1.5 text-xs text-crimson-400 truncate">
            <Lock className="w-3 h-3 flex-shrink-0" aria-label="End-to-end encrypted" />
            {roomSubtitle(room, me)}
          </p>
        </div>
        <button onClick={onOpenSettings} title="Chat settings" aria-label="Chat settings" data-tv-id="thread-settings"
          className="ml-auto p-2 rounded-xl text-crimson-400 hover:text-crimson-100 hover:bg-crimson-900/40 transition-colors">
          <Settings2 className="w-5 h-5" />
        </button>
      </div>
      <KeyNotices roomId={room.id} />

      <div ref={scrollRef} onScroll={onScroll} className="flex-grow overflow-y-auto overscroll-contain px-3 sm:px-5 py-4">
        {loading ? (
          <div className="h-full flex items-center justify-center"><Loader2 className="w-6 h-6 text-crimson-500 animate-spin" /></div>
        ) : messages.length === 0 ? (
          <p className="h-full flex items-center justify-center text-sm text-crimson-400 italic">Say hello, or send a song or a show.</p>
        ) : (
          <ol className="space-y-1.5">
            {hasOlder && (
              <li className="flex justify-center pb-3">
                <button onClick={loadOlder} disabled={loadingOlder}
                  className="text-[11px] font-black uppercase tracking-widest text-crimson-500 hover:text-crimson-300 disabled:opacity-50">
                  {loadingOlder ? 'Loading…' : 'Earlier messages'}
                </button>
              </li>
            )}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const stamp = !prev || new Date(m.created_at) - new Date(prev.created_at) > STAMP_GAP_MS;
              const showSender = room.kind === 'group' && !m.mine
                && (stamp || prev.mine || prev.sender?.handle !== m.sender?.handle);
              return (
                <li key={m.id}>
                  {stamp && <p className="text-center text-[10px] font-bold text-crimson-400 my-3">{formatWhen(m.created_at)}</p>}
                  <div className={`flex flex-col ${m.mine ? 'items-end' : 'items-start'}`}>
                    {showSender && (
                      <div className="flex items-center gap-1.5 mt-2 mb-1 ml-1">
                        <Avatar url={m.sender?.avatar_url} name={memberName(m.sender)} className="w-5 h-5 text-[9px]" />
                        <p className="text-[10px] font-black text-crimson-400">{memberName(m.sender)}</p>
                      </div>
                    )}
                    <div className={`max-w-[85%] space-y-2 px-3.5 py-2.5 rounded-2xl text-sm ${
                      m.mine
                        ? 'bg-crimson-600 text-white rounded-br-sm'
                        : 'bg-crimson-950/60 border border-crimson-900/60 text-crimson-100 rounded-bl-sm'
                    }`}>
                      <Bubble m={m} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {error && <p className="px-5 pb-2 text-xs font-bold text-amber-400">{error}</p>}
      <form onSubmit={handleSubmit} data-tv-row="composer" className="flex items-center gap-2 px-3 sm:px-4 py-3 border-t border-crimson-900/40 flex-shrink-0">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Encrypted message"
          maxLength={2000}
          aria-label="Message"
          enterKeyHint="send"
          data-tv-id="message-input"
          data-tv-default=""
          className="flex-grow min-w-0 px-4 py-3 bg-crimson-950/60 border border-crimson-900/60 rounded-2xl text-crimson-50 placeholder-crimson-400 text-base sm:text-sm font-medium focus:outline-none focus:border-crimson-500 transition-all"
        />
        <button type="submit" disabled={sending || !draft.trim()} aria-label="Send" data-tv-id="message-send"
          className="p-3 bg-crimson-600 hover:bg-crimson-500 text-white rounded-2xl transition-all disabled:opacity-40 disabled:hover:bg-crimson-600">
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );
}
