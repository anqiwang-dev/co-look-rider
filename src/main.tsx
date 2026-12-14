import React from 'react';
import ReactDOM from 'react-dom/client';
import '../design/tokens.css';
import './styles/base.css';
import './styles/mobile.css';
import { App } from './App';
// last, so the frosted glass pass (anqi, dec 13) overrides the component css
import './styles/glass.css';
// then the palantir version's system over the light plate (anqi, dec 14)
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import './pl/pl-tokens.css';
import './pl/pl-global.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
