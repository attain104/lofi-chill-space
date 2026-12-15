import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import './pet.css';
import { PetApp } from './PetApp';

const rootEl = document.getElementById('pet-root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <PetApp />
    </StrictMode>,
  );
}
