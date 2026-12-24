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

// Thin line icons in the text colour.
function LineIcon({ size = 22, children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const MenuIcon = () => (
  <LineIcon size={24}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </LineIcon>
);
export const CloseIcon = () => (
  <LineIcon size={24}>
    <path d="M6 6l12 12M18 6L6 18" />
  </LineIcon>
);
export const SearchIcon = () => (
  <LineIcon>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </LineIcon>
);
export const ArrowRightIcon = () => (
  <LineIcon size={18}>
    <path d="M4 12h16M14 6l6 6-6 6" />
  </LineIcon>
);
export const BedIcon = () => (
  <LineIcon size={40}>
    <path d="M3 19V6M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5" />
    <circle cx="7" cy="11.5" r="1.8" />
  </LineIcon>
);
export const TransferIcon = () => (
  <LineIcon size={40}>
    <path d="M3 9.5L12 4l9 5.5M5 10v8M10 10v8M14 10v8M19 10v8M3 20.5h18" />
  </LineIcon>
);
export const RulerIcon = () => (
  <LineIcon size={40}>
    <path d="M2.5 16L16 2.5l5.5 5.5L8 21.5ZM12.5 6l2 2M9.5 9l3 3M6.5 12l2 2" />
  </LineIcon>
);
export const TickIcon = () => (
  <LineIcon size={40}>
    <path d="M12 3l7.5 3v5.5c0 4.5-3 7.7-7.5 9.5-4.5-1.8-7.5-5-7.5-9.5V6ZM8.5 12l2.5 2.5 4.5-5" />
  </LineIcon>
);
