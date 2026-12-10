import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChalkDefs } from 'dstark';
import 'dstark/styles.css';
import './kubelens.css';
import { App } from './App';
import { MobileGate } from './components/MobileGate';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChalkDefs />
    <MobileGate>
      <App />
    </MobileGate>
  </StrictMode>,
);
