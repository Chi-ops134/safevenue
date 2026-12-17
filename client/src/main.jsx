import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { IS_PREVIEW } from './lib/api.js';
import App from './App.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { MetaProvider } from './lib/meta.jsx';
import './styles/app.css';

// The static preview is hosted as a single page, so it routes with the URL hash
const Router = IS_PREVIEW ? HashRouter : BrowserRouter;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <MetaProvider>
          <App />
        </MetaProvider>
      </AuthProvider>
    </Router>
  </React.StrictMode>,
);
