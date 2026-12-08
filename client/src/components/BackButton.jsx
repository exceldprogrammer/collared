import { useNavigate } from 'react-router-dom';
import { BackIcon } from './Icons.jsx';
import styles from './BackButton.module.css';

// Goes back in history; falls back to `to` when the page was opened directly.
export function BackButton({ label = 'Back', to = '/', filled = false }) {
  const navigate = useNavigate();
  const onClick = () => {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate(to);
  };
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`${styles.button} ${filled ? styles.filled : ''}`}
    >
      <BackIcon />
    </button>
  );
}
