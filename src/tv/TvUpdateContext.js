import { createContext, useContext } from 'react';

const EMPTY_UPDATE = {
  enabled: false,
  appVersion: '',
  checking: false,
  checkError: null,
  checkedAt: 0,
  available: null,
  status: null,
  permissionPending: false,
  promptOpen: false,
  checkForUpdates: async () => null,
  installUpdate: async () => false,
  openPrompt: () => {},
  dismissPrompt: () => {},
  cancelUpdate: async () => {},
  openPermissionSettings: async () => {},
};

export const TvUpdateContext = createContext(null);

export function useTvUpdate() {
  return useContext(TvUpdateContext) ?? EMPTY_UPDATE;
}
