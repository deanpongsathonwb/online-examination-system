import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initFocusModalityTracker } from './utils/focusModality';
import { reconcileSeedVersion } from './utils/seedReconciler';
import './index.css';
import App from './App';

reconcileSeedVersion();
initFocusModalityTracker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
