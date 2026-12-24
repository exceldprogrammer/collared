import { useSyncExternalStore } from 'react';

// Theme lives on <html data-theme="light|dark">. public/theme-init.js sets it
// before first paint; this module keeps it in sync with the toggle and other tabs.
// Light is the default whatever the device is set to.
export const THEME_KEY = 'collared-theme';

const listeners = new Set();

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  listeners.forEach((l) => l());
}

export function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage blocked: the theme still changes for this visit.
  }
  apply(theme);
}

// Another tab toggled the theme.
window.addEventListener('storage', (e) => {
  if (e.key === THEME_KEY) apply(e.newValue === 'dark' ? 'dark' : 'light');
});

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme);
  const toggle = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  return { theme, toggle };
}
