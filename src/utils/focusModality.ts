type FocusModality = 'keyboard' | 'pointer';

let currentModality: FocusModality = 'pointer';
let initialized = false;

function setModality(modality: FocusModality): void {
  currentModality = modality;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-focus-modality', modality);
  }
}

export function initFocusModalityTracker(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  setModality('pointer');

  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if (e.metaKey || e.altKey || e.ctrlKey) return;
      if (
        e.key === 'Tab' ||
        e.key === 'Enter' ||
        e.key === ' ' ||
        e.key.startsWith('Arrow')
      ) {
        setModality('keyboard');
      }
    },
    { capture: true, passive: true },
  );

  window.addEventListener(
    'pointerdown',
    () => {
      setModality('pointer');
    },
    { capture: true, passive: true },
  );
}

export function wasKeyboardInteraction(): boolean {
  return currentModality === 'keyboard';
}
