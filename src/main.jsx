import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initInstallButton } from './install.js';
import App from './App.jsx';
import './styles.css';

// Before rendering: the browser may fire beforeinstallprompt right after load.
initInstallButton({ appName: 'Duelbench', selector: '.header-inner' });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
