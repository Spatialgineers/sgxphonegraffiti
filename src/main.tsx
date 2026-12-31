import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './consola.css';
import './rffiti.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
