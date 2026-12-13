import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { createWebMissionApi } from './utils/webMissionApi';

if (typeof window !== 'undefined' && !window.missionAPI) {
  window.missionAPI = createWebMissionApi();
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
