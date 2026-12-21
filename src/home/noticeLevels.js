import { AlertTriangle, Info, OctagonAlert } from 'lucide-react';

export const LEVEL_STYLES = {
  info: { icon: Info, box: 'bg-crimson-950/40 border-crimson-900/50', accent: 'text-crimson-400' },
  warning: { icon: AlertTriangle, box: 'bg-amber-500/5 border-amber-500/30', accent: 'text-amber-400' },
  critical: { icon: OctagonAlert, box: 'bg-red-500/10 border-red-500/40', accent: 'text-red-400' },
};
