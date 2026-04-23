import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Global mitigation for face-api / tfjs environment detection issues
// This prevents the "Cannot set property fetch" error in restricted environments
try {
  const win = window as any;
  if (!win.process) win.process = { env: {} };
  win.process.browser = true;
  
  // Try to make fetch writable before any libraries load
  const originalFetch = window.fetch;
  if (originalFetch) {
    Object.defineProperty(window, 'fetch', {
      value: originalFetch.bind(window),
      configurable: true,
      writable: true,
      enumerable: true
    });
  }
} catch (e) {
  // Silent fail if property is already locked down
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
