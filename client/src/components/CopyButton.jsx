import { useState } from 'react';

/** Copies text and says so for two seconds. */
export function CopyButton({ text, label, className, children = 'Copy', onCopied }) {
  const [state, setState] = useState('idle'); // 'idle' | 'copied' | 'blocked'
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
      onCopied?.();
    } catch {
      setState('blocked'); // the text is on screen to select by hand
    }
    setTimeout(() => setState('idle'), 2000);
  }
  return (
    <button type="button" className={className} onClick={copy} aria-label={label}>
      <span aria-live="polite">
        {state === 'copied' ? 'Copied' : state === 'blocked' ? "Couldn't copy" : children}
      </span>
    </button>
  );
}
