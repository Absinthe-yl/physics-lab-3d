import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initializeAnalytics } from './core/analytics';
import { initializeNativeShell } from './core/native/capacitorBridge';
import './index.css';

initializeNativeShell();
initializeAnalytics();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
