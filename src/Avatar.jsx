// A member's profile picture, or the first letter of their name without one.
// `url` is the server's /avatars/{token} path, or a blob: URL for a preview.
import { useState } from 'react';

import { API_BASE_URL } from './api/config';

export default function Avatar({ url, name, className = 'w-10 h-10 text-sm' }) {
  const [failed, setFailed] = useState(null);
  const shape = `${className} flex-shrink-0 rounded-full bg-crimson-900/60`;
  if (url && failed !== url) {
    const src = url.startsWith('/') ? `${API_BASE_URL}${url}` : url;
    return <img src={src} alt="" loading="lazy" onError={() => setFailed(url)} className={`${shape} object-cover`} />;
  }
  const initial = Array.from((name || '?').replace(/^@/, ''))[0] || '?';
  return (
    <span aria-hidden="true" className={`${shape} flex items-center justify-center text-crimson-200 font-black uppercase`}>
      {initial}
    </span>
  );
}
