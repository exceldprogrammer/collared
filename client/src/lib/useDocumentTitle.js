import { useEffect } from 'react';

export const BRAND = 'Collared';

// Sets the browser tab title, e.g. "Your cart · Collared". No title = brand only.
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${BRAND}` : BRAND;
  }, [title]);
}
