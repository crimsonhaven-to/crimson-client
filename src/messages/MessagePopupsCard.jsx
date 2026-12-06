import { useState } from 'react';
import { BellRing, Check, Eye } from 'lucide-react';

import PrefToggle from '../account/PrefToggle';
import { setNotifyPrefs, useNotifyPrefs } from './notifyPrefs';
import { turnOffPopups, turnOnPopups } from './popups';
import { permissionState, platformKind, systemNotificationsSupported } from './systemNotifications';

const WHEN = {
  desktop: 'The app keeps running in the tray when you close its window, so popups still arrive.',
  mobile: 'While the app is closed it also checks every 15 minutes, straight with this server and no one else. Android may stretch that when the phone is idle or the app is rarely opened.',
  browser: 'Popups arrive while a crimsonhaven tab is open, even in the background.',
};

export default function MessagePopupsCard() {
  const prefs = useNotifyPrefs();
  const [refused, setRefused] = useState(false);

  if (!systemNotificationsSupported()) return null;

  const toggle = async () => {
    if (prefs.enabled) {
      await turnOffPopups();
      return;
    }
    setRefused(!(await turnOnPopups()));
  };

  return (
    <div className="bg-crimson-950/30 backdrop-blur-xl border border-crimson-900/40 p-8 sm:p-10 rounded-[2.5rem] space-y-6 shadow-2xl">
      <div className="flex items-start justify-between gap-6">
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-crimson-500">
            <BellRing className="w-6 h-6" />
            <h3 className="text-lg font-black text-crimson-50 uppercase tracking-tighter">Message Popups</h3>
          </div>
          <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
            A popup when someone messages you and crimsonhaven is not in front. {WHEN[platformKind()]}
          </p>
        </div>
        <PrefToggle active={prefs.enabled} onClick={toggle} label="Toggle message popups" />
      </div>
      {prefs.enabled && (
        <div className="flex items-start justify-between gap-6 pt-2 border-t border-crimson-900/40">
          <div className="space-y-1.5">
            <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-crimson-300">
              <Eye className="w-3.5 h-3.5" /> Show the message
            </p>
            <p className="text-xs text-crimson-400 leading-relaxed max-w-md">
              Off, a popup only says who wrote, so nothing is readable on a locked screen.
            </p>
          </div>
          <PrefToggle active={prefs.previews} onClick={() => setNotifyPrefs({ previews: !prefs.previews })} label="Toggle message text in popups" />
        </div>
      )}
      {refused && (
        <p className="text-xs font-bold text-amber-400">
          Notifications are blocked for crimsonhaven. Allow them in your browser or system settings, then try again.
        </p>
      )}
      <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400">
        <Check className="w-3.5 h-3.5 text-green-500" /> Saved on this device
      </p>
    </div>
  );
}

// A one-time nudge in the inbox, since few members visit the settings.
export function PopupsHint() {
  const prefs = useNotifyPrefs();
  if (!systemNotificationsSupported() || prefs.enabled || prefs.hintDismissed || permissionState() === 'denied') return null;
  return (
    <div className="flex items-center gap-2 mx-3 mt-3 px-3 py-2.5 rounded-2xl bg-crimson-500/10 border border-crimson-500/20 text-xs text-crimson-200">
      <BellRing className="w-4 h-4 flex-shrink-0 text-crimson-400" />
      <span className="flex-grow">Get a popup for new messages?</span>
      <button onClick={turnOnPopups} className="font-black uppercase tracking-widest text-[10px] text-crimson-300 hover:text-white">Turn on</button>
      <button onClick={() => setNotifyPrefs({ hintDismissed: true })} className="font-black uppercase tracking-widest text-[10px] text-crimson-500 hover:text-crimson-300">No</button>
    </div>
  );
}
