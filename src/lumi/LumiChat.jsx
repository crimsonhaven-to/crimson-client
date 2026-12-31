import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Loader2, Music, Play, RotateCcw, Send, X } from 'lucide-react';

import { musicApi } from '../music/hooks';
import { playTracks } from '../music/player';
import { useLumiChat } from './hooks';

const ACTION_BUTTON = 'flex items-center gap-2 px-4 py-2.5 bg-crimson-600 hover:bg-crimson-500 text-white rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all shadow-[0_8px_20px_rgba(255,0,60,0.2)] disabled:opacity-60';

function startPlaylist(data, action) {
  const ready = data.tracks.filter((t) => t.status === 'ready');
  const picked = ready.findIndex((t) => t.id === action.track_id);
  const start = picked >= 0 ? picked : action.shuffle ? Math.floor(Math.random() * ready.length) : 0;
  const source = { name: data.playlist.name, path: `/music/playlist/${data.playlist.id}` };
  playTracks(ready, start, source, { shuffle: action.shuffle });
}

// The playlist is fetched as soon as the button appears: Safari only lets audio
// start inside the tap itself, and a network wait in between would lose it.
function PlayMusicButton({ action }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    musicApi.playlist(action.playlist_id).then(
      (d) => { if (live) setData(d); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [action.playlist_id]);

  return (
    <button disabled={!data} onClick={() => startPlaylist(data, action)} className={ACTION_BUTTON}>
      {data ? <Music className="w-3.5 h-3.5" /> : !failed && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      <span className="truncate max-w-[14rem]">{failed ? 'That playlist would not load' : action.label}</span>
    </button>
  );
}

function Bubble({ msg, onOpen }) {
  const mine = msg.role === 'user';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] space-y-2 ${mine ? 'items-end' : 'items-start'} flex flex-col`}>
        <div
          className={`px-4 py-2.5 rounded-2xl text-sm font-medium leading-relaxed whitespace-pre-wrap break-words ${
            mine
              ? 'bg-crimson-600 text-white rounded-br-sm'
              : msg.error
                ? 'bg-crimson-950/60 border border-crimson-700/50 text-crimson-300 rounded-bl-sm'
                : 'bg-crimson-950/50 border border-crimson-900/60 text-crimson-100 rounded-bl-sm'
          }`}
        >
          {msg.content}
          {/* A caret while the reply is still streaming, so a slow first token
              reads as "thinking" rather than "broken". */}
          {msg.pending && !msg.content && (
            <span className="inline-flex gap-1 items-center text-crimson-500">
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse [animation-delay:300ms]" />
            </span>
          )}
          {msg.pending && msg.content && <span className="inline-block w-1.5 h-4 -mb-0.5 ml-0.5 bg-crimson-500 animate-pulse" />}
        </div>

        {/* Tool results that resolved to something playable. The backend hands
            over a route, never a navigation: the client owns its own router. */}
        {(msg.actions || []).map((a) => {
          if (a.type === 'open') {
            return (
              <button key={a.route} onClick={() => onOpen(a.route)} className={ACTION_BUTTON}>
                <Play className="w-3.5 h-3.5" />
                <span className="truncate max-w-[14rem]">{a.label}</span>
              </button>
            );
          }
          if (a.type === 'play_music') {
            return <PlayMusicButton key={`${a.playlist_id}:${a.track_id}`} action={a} />;
          }
          return null;
        })}
      </div>
    </div>
  );
}

export default function LumiChat({ greeting, onClose, autoFocusInput = false }) {
  const [draft, setDraft] = useState('');
  const { messages, busy, send, reset } = useLumiChat();
  const navigate = useNavigate();
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (autoFocusInput) inputRef.current?.focus();
  }, [autoFocusInput]);

  const openRoute = (route) => {
    onClose?.();
    navigate(route);
  };

  const submitMessage = () => {
    if (!draft.trim() || busy) return;
    send(draft);
    setDraft('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitMessage();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      submitMessage();
    }
  };

  return (
    <>
      <div data-tv-row="lumi-header" className="flex items-center gap-2.5 px-5 py-4 border-b border-crimson-900/60 flex-shrink-0">
        <Bot className="w-4 h-4 text-crimson-500" />
        <h2 className="text-[11px] font-black uppercase tracking-widest text-crimson-400">Luminas Crimsonveil</h2>
        <button
          onClick={reset}
          title="Start a new conversation"
          aria-label="Start a new conversation"
          data-tv-id="lumi-reset"
          className="ml-auto p-2 rounded-xl text-crimson-500 hover:text-crimson-300 hover:bg-crimson-900/40 transition-all"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        {onClose && (
          <button
            onClick={onClose}
            title="Dismiss"
            aria-label="Dismiss"
            data-tv-id="lumi-close"
            className="p-2 rounded-xl text-crimson-500 hover:text-crimson-300 hover:bg-crimson-900/40 transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div ref={scrollRef} className="flex-grow min-h-0 overflow-y-auto overscroll-contain px-5 py-5 space-y-4">
        {messages.length === 0 && greeting && (
          <div className="flex justify-start">
            <div className="max-w-[85%] px-4 py-2.5 rounded-2xl rounded-bl-sm bg-crimson-950/50 border border-crimson-900/60 text-crimson-100 text-sm font-medium leading-relaxed italic">
              {greeting}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          // Index is a safe key here: the list is strictly append-only and the
          // tail entry is mutated in place rather than reordered.
          <Bubble key={i} msg={m} onOpen={openRoute} />
        ))}
      </div>

      <form onSubmit={handleSubmit} data-tv-row="lumi-composer" className="flex items-center gap-2 px-4 py-4 border-t border-crimson-900/60 flex-shrink-0">
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask the empress…"
          maxLength={2000}
          aria-label="Message Lumi"
          enterKeyHint="send"
          data-tv-id="lumi-input"
          data-tv-default=""
          className="flex-grow min-w-0 px-4 py-3 bg-crimson-950/60 border border-crimson-900/60 rounded-2xl text-crimson-50 placeholder-crimson-400 text-sm font-bold focus:outline-none focus:border-crimson-500 transition-all"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          aria-label="Send"
          data-tv-id="lumi-send"
          className="p-3 bg-crimson-600 hover:bg-crimson-500 text-white rounded-2xl transition-all disabled:opacity-40 disabled:hover:bg-crimson-600"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </>
  );
}
