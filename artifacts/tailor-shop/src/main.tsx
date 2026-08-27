import { setBaseUrl } from '@workspace/api-client-react';

import { API_BASE } from './lib/api-base';

import { createRoot } from 'react-dom/client';

import App from './App';

import './index.css';

// Generated hooks issue relative '/api/...' URLs; in a cross-origin deploy
// (GitHub Pages UI, API elsewhere) they need the API host prepended.
setBaseUrl(API_BASE || null);

createRoot(document.getElementById('root')!).render(<App />);
