// Icons copied from the reference designs. All decorative: aria-hidden.

export function BagIcon({ stroke = 'var(--paper)' }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 7h12l1 13H5L6 7Z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--wine)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

export function ChatIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--wine)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 20l1.5-4.5A8 8 0 1 1 9 19.5L4 20Z" />
    </svg>
  );
}

export function HostelIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--wine)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 21V4h11v17" />
      <path d="M3 21h18" />
      <path d="M13 12h.01" />
    </svg>
  );
}

// Large decorative collar, drawn in the hero. Uses currentColor.
export function CollarMark({ className }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        d="M20 14l12 13 12-13"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 14l-6 8 9 9 9-4M44 14l6 8-9 9-9-4"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M32 27v30" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="32" cy="36" r="1.6" fill="currentColor" />
      <circle cx="32" cy="46" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function ArrowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  );
}

export function SunIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
    </svg>
  );
}

// Theme-aware fills (CSS variables), so silhouettes follow light/dark mode.
const TONES = {
  white: { fill: 'var(--white)', outlined: true },
  wine: { fill: 'var(--wine)', outlined: false },
  pink: { fill: 'var(--pink)', outlined: true },
};
export const TONE_CYCLE = ['white', 'wine', 'pink'];

// Shirt silhouette: the fallback shown when a product has no photo.
export function ShirtSilhouette({ size, tone = 'pink', strokeWidth = 1.5 }) {
  const t = TONES[tone] ?? TONES.pink;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <path
        d="M42 14L20 24 8 46l16 8 6-10v62h60V44l6 10 16-8-12-22-22-10q-18 14-36 0Z"
        fill={t.fill}
        {...(t.outlined ? { stroke: 'var(--wine)', strokeOpacity: 0.3, strokeWidth } : {})}
        strokeLinejoin="round"
      />
    </svg>
  );
}
