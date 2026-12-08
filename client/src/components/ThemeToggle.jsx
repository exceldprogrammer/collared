import { useTheme } from '../lib/theme.js';
import { MoonIcon, SunIcon } from './Icons.jsx';
import styles from './ThemeToggle.module.css';

// Round button that switches between light and dark mode.
// onPink: used on the pink Home hero, where the text is always dark.
export function ThemeToggle({ onPink = false }) {
  const { theme, toggle } = useTheme();
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
      className={`${styles.button} ${onPink ? styles.onPink : ''}`}
    >
      <span key={theme} className={styles.icon}>
        {isDark ? <SunIcon /> : <MoonIcon />}
      </span>
    </button>
  );
}
