import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { kindStyle } from '../browse/hubHelpers';
import { useUnifiedSearch } from './hooks';

export default function TitleSearch({ onSelect }) {
  const [queryName, setQueryName] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selected, setSelected] = useState(null);
  const query = queryName.trim();
  const { results, searching } = useUnifiedSearch(query);
  const active = Math.max(0, results.indexOf(selected));
  const hint = query.length < 3 ? 'Type at least 3 characters.' : searching ? 'Searching…' : 'No matching titles found.';
  const input = useRef(null);
  const list = useRef(null);

  useEffect(() => {
    const focusSearch = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target.closest('input, textarea, [contenteditable], [role="dialog"]') || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      input.current.focus();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  useEffect(() => {
    if (selected) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [active, selected]);

  function select(item) {
    setShowSuggestions(false);
    onSelect(item);
  }

  function handleKey(event) {
    if (event.key === 'Escape') setShowSuggestions(false);
    if (!results.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
    setShowSuggestions(true);
    setSelected(results[next]);
  }

  return (
    <form
      role="search"
      className="relative"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setShowSuggestions(false);
      }}
      onSubmit={event => {
        event.preventDefault();
        if (results[active]) select(results[active]);
        else {
          input.current.focus();
          setShowSuggestions(true);
        }
      }}
    >
      <div className="title-search">
        <Search className="w-5 shrink-0 text-crimson-400" />
        <input
          ref={input}
          role="combobox"
          enterKeyHint="search"
          autoComplete="off"
          aria-label="Search all titles"
          aria-expanded={showSuggestions}
          aria-autocomplete="list"
          aria-controls="title-results"
          aria-activedescendant={showSuggestions && results[active] ? `result-${active}` : undefined}
          placeholder="Search all titles..."
          value={queryName}
          onFocus={() => setShowSuggestions(!!query)}
          onChange={event => {
            setQueryName(event.target.value);
            setShowSuggestions(!!event.target.value.trim());
            setSelected(null);
          }}
          onKeyDown={handleKey}
          className="flex-1 min-w-0 outline-none text-base placeholder:text-[var(--muted)]"
        />
        {!queryName && <kbd className="hidden lg:block border border-[var(--edge)] px-2 text-sm text-[var(--muted)]">/</kbd>}
        <button type="submit" aria-label="Search" className="action h-full px-4 sm:px-6 flex items-center gap-2">
          <span className="hidden sm:inline">Search</span><ArrowRight size={19} />
        </button>
      </div>
      {showSuggestions && (
        <div className="search-results">
          <div id="title-results" role="listbox" ref={list} aria-label="Matching titles">
            {results.map((item, i) => (
              <button
                key={i} id={`result-${i}`} type="button" role="option" aria-selected={active === i} tabIndex={-1}
                onMouseDown={event => event.preventDefault()}
                onClick={() => select(item)}
                className="flex w-full text-left items-center gap-3 px-3 py-2 hover:bg-crimson-500/10 aria-selected:bg-crimson-500/20"
              >
                {item.poster && <img src={item.poster} alt="" className="w-9 h-13 object-cover" />}
                <span className="flex-1 truncate text-sm font-bold">{item.title || item.name}</span>
                <span className="font-display uppercase text-xs text-crimson-300">{kindStyle(item.kind).label}</span>
              </button>
            ))}
          </div>
          {!results.length && <p role="status" className="p-5 text-sm">{hint}</p>}
        </div>
      )}
    </form>
  );
}
