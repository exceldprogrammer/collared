import { useSyncExternalStore } from 'react';

// Theme lives on <html data-theme="light|dark">. public/theme-init.js sets it
// before first paint; this module keeps it in sync with the toggle, other tabs,
// and the device setting (until the customer picks one themselves).
export const THEME_KEY = 'collared-theme';

const listeners = new Set();
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function stored() {
  try {
    const t = window.localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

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

// Device setting changes: follow it only if the customer never chose.
darkQuery.addEventListener('change', (e) => {
  if (!stored()) apply(e.matches ? 'dark' : 'light');
});

// Another tab toggled the theme.
window.addEventListener('storage', (e) => {
  if (e.key === THEME_KEY) apply(stored() ?? (darkQuery.matches ? 'dark' : 'light'));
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
