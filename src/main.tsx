import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/space-grotesk/index.css';
import '@fontsource-variable/source-serif-4/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import './styles.css';
import App from './App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('Draftline root element is missing');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
