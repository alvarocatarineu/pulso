import type { SonidoId } from '../estado/tipos.ts';

// Cada sonido se reconoce por su forma, no solo por el color (PRD 4.6).
const FORMAS: Readonly<Record<SonidoId, string>> = {
  bombo: 'M16 2a14 14 0 1 0 0 28a14 14 0 1 0 0-28z',
  caja: 'M4 4h24v24H4z',
  platillo: 'M16 1L31 16L16 31L1 16z',
  palmada: 'M2 3L14 16L2 29zM30 3L18 16L30 29z',
};

export function Forma({ sonido, lado }: { sonido: SonidoId; lado: number }) {
  return (
    <svg aria-hidden="true" width={lado} height={lado} viewBox="0 0 32 32" fill="currentColor">
      <path d={FORMAS[sonido]} />
    </svg>
  );
}

function Trazo({ d, lado = 18, grosor = 2 }: { d: string; lado?: number; grosor?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={lado}
      height={lado}
      viewBox={`0 0 ${lado} ${lado}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

export const IconoLista = () => <Trazo d="M2 4h14M2 9h14M2 14h9" />;
export const IconoGuardado = () => <Trazo lado={16} d="M2.5 8.5l3.5 3.5 7.5-8" />;
export const IconoDescargar = () => <Trazo d="M9 2v9M5 7.5l4 4 4-4M2.5 15.5h13" />;
export const IconoDeshacer = () => <Trazo d="M6 3L2.5 6.5 6 10M3 6.5h7.5a4.5 4.5 0 010 9H6" />;
export const IconoRehacer = () => <Trazo d="M12 3l3.5 3.5L12 10M15 6.5H7.5a4.5 4.5 0 000 9H12" />;

export const IconoCerrar = ({ lado = 20 }: { lado?: 16 | 20 }) => (
  <Trazo
    lado={lado}
    grosor={2.2}
    d={lado === 20 ? 'M4 4l12 12M16 4L4 16' : 'M3 3l10 10M13 3L3 13'}
  />
);
export const IconoMas = () => <Trazo grosor={2.2} d="M9 3v12M3 9h12" />;
export const IconoLapiz = () => (
  <Trazo lado={20} grosor={1.8} d="M3 17l1-4L13.5 3.5l3 3L7 16l-4 1zM11.5 5.5l3 3" />
);
export const IconoDuplicar = () => <Trazo lado={20} grosor={1.8} d="M7 7h10v10H7zM13 7V3H3v10h4" />;
export const IconoPapelera = () => (
  <Trazo
    lado={20}
    grosor={1.8}
    d="M3 5.5h14M8 5.5V3h4v2.5M5 5.5L6 17h8l1-11.5M8.5 9v4.5M11.5 9v4.5"
  />
);

export function IconoReproducir({ sonando }: { sonando: boolean }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
      <path d={sonando ? 'M3 3h12v12H3z' : 'M4 2l12 7-12 7z'} />
    </svg>
  );
}

export const IconoMarca = () => (
  <svg
    aria-hidden="true"
    width="18"
    height="18"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2.5 8.5l3.5 3.5 7.5-8" />
  </svg>
);
