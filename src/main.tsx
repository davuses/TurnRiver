import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { tryAutoReloadForChunkError } from './utils/chunkRecovery';

// Recover transparently if an open tab requests a stale hashed chunk after a new deploy.
window.addEventListener('vite:preloadError', (event) => {
  if (tryAutoReloadForChunkError()) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(<App />);
