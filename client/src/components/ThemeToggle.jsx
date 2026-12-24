import { useTheme } from '../lib/theme.js';
import { MoonIcon, SunIcon } from './Icons.jsx';
import styles from './ThemeToggle.module.css';

// Round button that switches between light and dark mode.
export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
      className={styles.button}
    >
      <span key={theme} className={styles.icon}>
        {isDark ? <SunIcon /> : <MoonIcon />}
      </span>
    </button>
  );
}
