import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

// Offline support + "add to home screen". Updates apply automatically.
if (import.meta.env.PROD) registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* HashRouter: works on any static host without server rewrites */}
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
