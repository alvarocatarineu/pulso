import '@fontsource-variable/bricolage-grotesque/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
// Los estilos generales van antes que los de cada componente, para que estos puedan ajustarlos.
import './estilos/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Arranque, abrirSesion } from './pantalla/Arranque.tsx';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento «raiz» en index.html');

// El turno se pide antes de dibujar nada: así, al abrir, no se ve pasar una pantalla provisional.
const inicial = await abrirSesion();

createRoot(raiz).render(
  <StrictMode>
    <Arranque inicial={inicial} />
  </StrictMode>,
);
