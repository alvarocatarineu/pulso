import type { Ajustes, SonidoId } from '../estado/tipos.ts';

export const FRECUENCIA = 48000;

/** Muestras (5 ms) del fundido con el que un golpe nuevo corta el anterior del mismo sonido. */
export const CORTE = 240;

/**
 * Pico que cada sonido no supera nunca. Suman 0,98: aunque coincidan los cuatro a todo volumen,
 * la mezcla no pasa de 1 y sobra margen para el redondeo.
 */
export const NIVEL_MAXIMO: Readonly<Record<SonidoId, number>> = {
  bombo: 0.4,
  caja: 0.245,
  platillo: 0.12,
  palmada: 0.215,
};

/**
 * Ganancia del golpe cortado: baja de 1 a 0 en CORTE muestras (tiene una más, el 0 final).
 * El ataque de todo golpe es justo su complemento (1 - curva). Por eso, si uno empieza donde el
 * anterior empieza a apagarse, los dos juntos tampoco superan NIVEL_MAXIMO.
 */
export const CURVA_CORTE: Float32Array<ArrayBuffer> = Float32Array.from(
  { length: CORTE + 1 },
  (_, n) => (1 - n / CORTE) ** 3,
);

/** Cuánto se acerca cada sonido a su pico: más alto suena más lleno, pero redondea más las crestas. */
const EMPUJE: Readonly<Record<SonidoId, number>> = {
  bombo: 0.62,
  caja: 0.5,
  platillo: 0.5,
  palmada: 0.5,
};

const SEMILLA: Readonly<Record<SonidoId, number>> = {
  bombo: 0x1f123bb5,
  caja: 0x2c9277b5,
  platillo: 0x5f356495,
  palmada: 0x3ade68b1,
};

type Muestras = Float32Array<ArrayBuffer>;

/** Recorrido exponencial: cada paso del control se oye igual de grande en todo el recorrido. */
function escala(minimo: number, maximo: number, control: number): number {
  return minimo * (maximo / minimo) ** (control / 100);
}

function crearRuido(semilla: number): () => number {
  let estado = semilla;
  return () => {
    estado ^= estado << 13;
    estado ^= estado >>> 17;
    estado ^= estado << 5;
    return estado / 0x80000000;
  };
}

function ruidoBlanco(semilla: number, largo: number): Muestras {
  const siguiente = crearRuido(semilla);
  const salida = new Float32Array(largo);
  for (let n = 0; n < largo; n++) salida[n] = siguiente();
  return salida;
}

type TipoFiltro = 'bajo' | 'alto' | 'banda' | 'estante';

/** Filtro de segundo orden (fórmulas de Robert Bristow-Johnson). Modifica las muestras recibidas. */
function filtrar(x: Muestras, tipo: TipoFiltro, corte: number, q = Math.SQRT1_2): Muestras {
  const w = (2 * Math.PI * corte) / FRECUENCIA;
  const cos = Math.cos(w);
  const alfa = Math.sin(w) / (2 * q);
  let b0 = alfa;
  let b1 = 0;
  let b2 = -alfa;
  let a0 = 1 + alfa;
  let a1 = -2 * cos;
  let a2 = 1 - alfa;
  if (tipo === 'bajo') {
    b1 = 1 - cos;
    b0 = b1 / 2;
    b2 = b0;
  } else if (tipo === 'alto') {
    b1 = -1 - cos;
    b0 = -b1 / 2;
    b2 = b0;
  } else if (tipo === 'estante') {
    // Sube 4 dB los agudos, como hace el oído al juzgar el volumen (norma ITU-R BS.1770).
    const a = 10 ** (4 / 40);
    const raiz = 2 * Math.sqrt(a) * alfa;
    b0 = a * (a + 1 + (a - 1) * cos + raiz);
    b1 = -2 * a * (a - 1 + (a + 1) * cos);
    b2 = a * (a + 1 + (a - 1) * cos - raiz);
    a0 = a + 1 - (a - 1) * cos + raiz;
    a1 = 2 * (a - 1 - (a + 1) * cos);
    a2 = a + 1 - (a - 1) * cos - raiz;
  }
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;
  a1 /= a0;
  a2 /= a0;
  let z1 = 0;
  let z2 = 0;
  for (let n = 0; n < x.length; n++) {
    const entrada = x[n];
    const salida = b0 * entrada + z1;
    z1 = b1 * entrada - a1 * salida + z2;
    z2 = b2 * entrada - a2 * salida;
    x[n] = salida;
  }
  return x;
}

/** Factor por muestra de una caída exponencial que tarda esos segundos en bajar 52 dB. */
function caida(segundos: number): number {
  return Math.exp(-6 / (segundos * FRECUENCIA));
}

function bombo({ tono, duracion, brillo }: Ajustes): Muestras {
  const grave = escala(38, 130, tono);
  const segundos = escala(0.12, 1.5, duracion);
  const empuje = escala(0.6, 6, brillo);
  const x = new Float32Array(Math.round(segundos * FRECUENCIA));

  // El chasquido del mazo: ruido muy breve, más fuerte y agudo cuanto más brillo.
  const clic = ruidoBlanco(SEMILLA.bombo, Math.round(0.03 * FRECUENCIA));
  const bajadaClic = Math.exp(-1 / (0.004 * FRECUENCIA));
  let nivelClic = escala(0.12, 1.2, brillo);
  for (let n = 0; n < clic.length; n++) {
    clic[n] *= nivelClic;
    nivelClic *= bajadaClic;
  }
  filtrar(clic, 'bajo', escala(700, 12000, brillo));

  const baja = caida(segundos);
  const bajaGolpe = Math.exp(-1 / (0.011 * FRECUENCIA));
  const bajaCuerpo = Math.exp(-1 / (Math.min(0.05, segundos * 0.12) * FRECUENCIA));
  const tope = Math.tanh(empuje);
  let nivel = 1;
  // Cuanto más arriba empieza la caída de tono, más se marca la pegada.
  let golpe = escala(1.4, 6.5, brillo);
  let cuerpo = 0.5;
  let fase = 0;
  for (let n = 0; n < x.length; n++) {
    // El seno redondeado gana armónicos con el brillo: así se oye también en altavoces pequeños.
    x[n] = (nivel * Math.tanh(empuje * Math.sin(fase))) / tope;
    if (n < clic.length) x[n] += clic[n];
    fase += (2 * Math.PI * grave * (1 + golpe + cuerpo)) / FRECUENCIA;
    nivel *= baja;
    golpe *= bajaGolpe;
    cuerpo *= bajaCuerpo;
  }
  return x;
}

/** Con mucho brillo manda el ruido: su límite sube con el tono para que este se siga notando. */
function limiteAgudo(tono: number): number {
  return escala(7500, 18000, tono);
}

function caja({ tono, duracion, brillo }: Ajustes): Muestras {
  const parche = escala(120, 380, tono);
  const segundos = escala(0.08, 1, duracion);
  const largo = Math.round(segundos * FRECUENCIA);

  // La bordona: ruido que sube con el parche y se abre hacia los agudos con el brillo.
  const x = ruidoBlanco(SEMILLA.caja, largo);
  const base = parche * 4;
  const agudo = escala(base * 1.5, limiteAgudo(tono), brillo);
  filtrar(x, 'alto', base);
  filtrar(x, 'bajo', agudo);
  filtrar(x, 'bajo', agudo);
  // Al abrir el filtro pasa más ruido; se compensa para que el brillo dosifique la mezcla.
  const nivelRuido = escala(0.5, 2.4, brillo) * Math.sqrt(6000 / agudo);

  const bajaRuido = caida(segundos);
  const bajaParche = caida(segundos * 0.6);
  const bajaGolpe = Math.exp(-1 / (0.008 * FRECUENCIA));
  let ruido = nivelRuido;
  let cuerpo = 0.6;
  let golpe = 0.7;
  let fase1 = 0;
  let fase2 = 0;
  for (let n = 0; n < largo; n++) {
    x[n] = ruido * x[n] + cuerpo * (Math.sin(fase1) + 0.45 * Math.sin(fase2));
    const paso = (2 * Math.PI * parche * (1 + golpe)) / FRECUENCIA;
    fase1 += paso;
    fase2 += paso * 1.78;
    ruido *= bajaRuido;
    cuerpo *= bajaParche;
    golpe *= bajaGolpe;
  }
  return x;
}

/** Seis notas que no encajan entre sí: juntas suenan a metal, no a acorde. */
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

function platillo({ tono, duracion, brillo }: Ajustes): Muestras {
  const segundos = escala(0.04, 1, duracion);
  const afinacion = escala(0.65, 1.5, tono);
  const base = escala(1800, 7500, tono);
  const x = ruidoBlanco(SEMILLA.platillo, Math.round(segundos * FRECUENCIA));
  for (let n = 0; n < x.length; n++) x[n] *= 0.9;
  for (const nota of METAL) {
    const paso = (nota * afinacion) / FRECUENCIA;
    let fase = 0;
    for (let n = 0; n < x.length; n++) {
      x[n] += fase < 0.5 ? 0.45 : -0.45;
      fase += paso;
      if (fase >= 1) fase -= 1;
    }
  }
  filtrar(x, 'alto', base);
  filtrar(x, 'alto', base);
  const agudo = escala(base * 1.1, 20000, brillo);
  filtrar(x, 'bajo', agudo);
  filtrar(x, 'bajo', agudo);
  const baja = caida(segundos);
  let nivel = 1;
  for (let n = 0; n < x.length; n++) {
    x[n] *= nivel;
    nivel *= baja;
  }
  return x;
}

const RAFAGAS = 3;
const ENTRE_RAFAGAS = Math.round(0.0105 * FRECUENCIA);

function palmada({ tono, duracion, brillo }: Ajustes): Muestras {
  const centro = escala(500, 2400, tono);
  const segundos = escala(0.07, 1, duracion);
  const cola = RAFAGAS * ENTRE_RAFAGAS;
  const x = ruidoBlanco(SEMILLA.palmada, cola + Math.round(segundos * FRECUENCIA));
  const aire = x.slice();
  filtrar(x, 'banda', centro, 1.4);
  // El brillo añade el aire de las manos por encima del cuerpo de la palmada.
  filtrar(aire, 'alto', centro);
  const mezclaAire = escala(0.06, 0.7, brillo);
  for (let n = 0; n < x.length; n++) x[n] += mezclaAire * aire[n];
  const agudo = escala(centro * 1.3, limiteAgudo(tono), brillo);
  filtrar(x, 'bajo', agudo);
  filtrar(x, 'bajo', agudo);

  // Varias manos que no caen a la vez: tres ráfagas secas y, después, la cola.
  const bajaRafaga = Math.exp(-1 / (0.0035 * FRECUENCIA));
  const bajaCola = caida(segundos);
  // La primera ráfaga sale más fuerte porque el ataque suave de generarGolpe le quita fuerza.
  let nivel = 1.5;
  for (let n = 0; n < x.length; n++) {
    if (n === cola) nivel = 0.9;
    else if (n > 0 && n < cola && n % ENTRE_RAFAGAS === 0) nivel = 1;
    x[n] *= nivel;
    nivel *= n < cola ? bajaRafaga : bajaCola;
  }
  return x;
}

const SINTESIS: Readonly<Record<SonidoId, (ajustes: Ajustes) => Muestras>> = {
  bombo,
  caja,
  platillo,
  palmada,
};

/** Lo fuerte que parece un golpe: su tramo de 40 ms con más energía, pesada como la pesa el oído. */
function sonoridad(x: Muestras): number {
  const pesada = filtrar(filtrar(x.slice(), 'estante', 1700), 'alto', 38, 0.5);
  const ventana = Math.round(0.04 * FRECUENCIA);
  let energia = 0;
  let maxima = 0;
  for (let n = 0; n < pesada.length; n++) {
    energia += pesada[n] ** 2;
    if (n >= ventana) energia -= pesada[n - ventana] ** 2;
    if (energia > maxima) maxima = energia;
  }
  return Math.sqrt(maxima / ventana);
}

/** Muestras de un golpe suelto, en mono. Con los mismos ajustes salen siempre idénticas. */
export function generarGolpe(sonido: SonidoId, ajustes: Ajustes): Float32Array<ArrayBuffer> {
  if (ajustes.volumen <= 0) return new Float32Array(0);
  const x = SINTESIS[sonido](ajustes);
  const ganancia = EMPUJE[sonido] / sonoridad(x);
  const nivel = NIVEL_MAXIMO[sonido] * (ajustes.volumen / 100) ** 1.5;
  const final = Math.round(x.length * 0.2);
  for (let n = 0; n < x.length; n++) {
    const y = x[n] * ganancia;
    // Redondea las crestas sin llegar nunca a 1: de aquí sale la garantía de NIVEL_MAXIMO.
    let salida = (nivel * y) / Math.sqrt(Math.sqrt(1 + y ** 4));
    if (n < CORTE) salida *= 1 - CURVA_CORTE[n];
    const quedan = x.length - 1 - n;
    if (quedan < final) salida *= 0.5 - 0.5 * Math.cos((Math.PI * quedan) / final);
    x[n] = salida;
  }
  return x;
}

/**
 * Suma un golpe a la mezcla. `inicio` y `corte` son posiciones enteras de `destino`; en `corte`
 * empieza a apagarse el golpe, que calla CORTE muestras después. Para que un golpe corte al
 * anterior, el `corte` del anterior es el `inicio` del nuevo.
 */
export function mezclarGolpe(
  destino: Float32Array,
  golpe: Float32Array,
  inicio: number,
  corte = Number.POSITIVE_INFINITY,
): void {
  const fin = Math.min(destino.length, inicio + golpe.length, corte + CORTE);
  for (let n = Math.max(0, inicio); n < fin; n++) {
    destino[n] += golpe[n - inicio] * (n > corte ? CURVA_CORTE[n - corte] : 1);
  }
}
