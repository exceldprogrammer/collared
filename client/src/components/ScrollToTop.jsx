import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// Start each new page at the top. Back/forward (POP) keeps the browser's own
// scroll restoration, so returning to a list lands where you left it.
export function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();

  useLayoutEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0);
  }, [pathname, type]);

  return null;
}
