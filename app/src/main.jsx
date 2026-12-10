import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';
import './styles-pages.css';
import './styles-admin.css';
import './styles-mobile.css';

const root = document.getElementById('root');

const tree = (
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

/**
 * Public routes ship as prerendered HTML (scripts/prerender.mjs), so the
 * markup is already in #root and has to be adopted rather than thrown away —
 * otherwise the visitor watches the page they can already read get replaced.
 * Routes with no prerendered file, and `npm run dev`, fall back to a normal
 * client render.
 */
if (root.firstElementChild) {
  hydrateRoot(root, tree);
} else {
  createRoot(root).render(tree);
}
