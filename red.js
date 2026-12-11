const CASILLAS = 48;
const CONTEXTO = 10;
const DIM = 3;
const INICIALES = 16;
const AJUSTES = {
  cadena: 0, respuesta: 0, frase: 0, vocabulario: 0, lecciones: 0, sentidos: 0, frasesInternet: 0,
  fuentesInternet: 2, ampliar: 8, letras: 0, neuronas: 0, minVeces: 4, vueltas: 15, ritmo: 450, maxFotos: 300
};
const sinTope = v => (v > 0 ? v : Infinity);
const topeRespuesta = () => (AJUSTES.respuesta > 0 ? AJUSTES.respuesta
  : (typeof pares !== 'undefined' ? pares.reduce((m, p) => Math.max(m, p.a.length), 600) : 600) + 40)
const FIN = '\n';
const PERIODOS = [8, 20, 50, 125, 320, 800];
const ENTRADAS = CASILLAS + CONTEXTO * DIM + PERIODOS.length * 2;

const posicion = n => PERIODOS.flatMap(p => [Math.sin(2 * Math.PI * n / p), Math.cos(2 * Math.PI * n / p)]);

const limpiar = t => t.toLowerCase().normalize('NFD')
  .replace(/c\s*#/g, ' c sharp ')
  .replace(/c\+\+/g, ' c mas mas ')
  .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim();

function trozos(frase) {
  const t = ' ' + frase + ' ';
  return Array.from({ length: t.length - 1 }, (_, i) => t.slice(i, i + 2));
}

function codificar(pregunta) {
  const v = new Array(CASILLAS).fill(0);
  for (const p of trozos(pregunta)) v[(p.charCodeAt(0) * 31 + p.charCodeAt(1)) % CASILLAS]++;
  const largo = Math.hypot(...v);
  return v.map(n => n / largo * 3);
}

function parecido(a, b) {
  const A = trozos(a), B = trozos(b), total = A.length + B.length;
  let comunes = 0;
  for (const p of A) {
    const i = B.indexOf(p);
    if (i >= 0) { comunes++; B.splice(i, 1); }
  }
  return 2 * comunes / total;
}

function leerDatos(texto) {
  const pares = [];
  let pregunta = null;
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*(tu|tú|ia)\s*:\s*(.*)$/i);
    if (!m) continue;
    if (m[1].toLowerCase() !== 'ia') pregunta = limpiar(m[2]);
    else if (pregunta && m[2].trim()) { pares.push({ q: pregunta, a: m[2].trim() }); pregunta = null; }
  }
  return pares;
}

const azar = escala => (Math.random() * 2 - 1) * escala;
const matriz = (filas, cols, escala) =>
  Array.from({ length: filas }, () => Array.from({ length: cols }, () => azar(escala)));

function crearRed(pares) {
  const letras = [FIN, ...new Set(pares.map(p => p.a).join(''))];
  const entradas = ENTRADAS;
  return {
    letras,
    E: matriz(letras.length, DIM, 1),
    W1: matriz(INICIALES, entradas, 1 / Math.sqrt(CASILLAS)),
    b1: new Array(INICIALES).fill(0),
    W2: matriz(letras.length, INICIALES, 0.1),
    b2: new Array(letras.length).fill(0),
    pasos: 0
  };
}

function agregarNeuronas(red, cuantas) {
  for (let n = 0; n < cuantas && red.b1.length < sinTope(AJUSTES.neuronas); n++) {
    red.W1.push(Array.from({ length: ENTRADAS }, () => azar(1 / Math.sqrt(CASILLAS))));
    red.b1.push(0);
    for (const fila of red.W2) fila.push(0);
  }
}

function agregarLetras(red, pares) {
  for (const letra of new Set(pares.map(p => p.a).join(''))) {
    if (red.letras.includes(letra)) continue;
    red.letras.push(letra);
    red.E.push(Array.from({ length: DIM }, () => azar(1)));
    red.W2.push(Array.from({ length: red.b1.length }, () => azar(0.1)));
    red.b2.push(0);
  }
}

function aContexto(red, escrito) {
  const ids = [...escrito].map(c => Math.max(0, red.letras.indexOf(c)));
  return new Array(CONTEXTO).fill(0).concat(ids).slice(-CONTEXTO);
}

function adelante(red, q, ctx, n = 0) {
  const x = q.slice();
  for (const id of ctx) x.push(...red.E[id]);
  x.push(...posicion(n));

  const h = red.W1.map((fila, j) => {
    let s = red.b1[j];
    for (let i = 0; i < x.length; i++) s += fila[i] * x[i];
    return Math.tanh(s);
  });

  const z = red.W2.map((fila, k) => {
    let s = red.b2[k];
    for (let j = 0; j < h.length; j++) s += fila[j] * h[j];
    return s;
  });

  const max = Math.max(...z);
  const exp = z.map(v => Math.exp(v - max));
  const suma = exp.reduce((a, b) => a + b, 0);
  return { x, h, p: exp.map(v => v / suma) };
}

function aprender(red, q, ctx, correcta, ritmo, n) {
  const { x, h, p } = adelante(red, q, ctx, n);
  const errorSalida = p.map((v, k) => v - (k === correcta ? 1 : 0));

  const errorOculta = h.map((v, j) => {
    let s = 0;
    for (let k = 0; k < errorSalida.length; k++) s += errorSalida[k] * red.W2[k][j];
    return s * (1 - v * v);
  });

  const errorEntrada = x.map((_, i) => {
    let s = 0;
    for (let j = 0; j < h.length; j++) s += errorOculta[j] * red.W1[j][i];
    return s;
  });

  for (let k = 0; k < errorSalida.length; k++) {
    for (let j = 0; j < h.length; j++) red.W2[k][j] -= ritmo * errorSalida[k] * h[j];
    red.b2[k] -= ritmo * errorSalida[k];
  }
  for (let j = 0; j < h.length; j++) {
    for (let i = 0; i < x.length; i++) red.W1[j][i] -= ritmo * errorOculta[j] * x[i];
    red.b1[j] -= ritmo * errorOculta[j];
  }
  ctx.forEach((id, pos) => {
    for (let d = 0; d < DIM; d++) red.E[id][d] -= ritmo * errorEntrada[CASILLAS + pos * DIM + d];
  });

  red.pasos++;
  return -Math.log(p[correcta] + 1e-12);
}

function crearEjemplos(red, pares) {
  const ejemplos = [];
  for (const { q, a } of pares) {
    const v = codificar(q);
    [...a, FIN].forEach((letra, i) => ejemplos.push({
      q: v,
      ctx: aContexto(red, a.slice(0, i)),
      n: i,
      correcta: red.letras.indexOf(letra)
    }));
  }
  return ejemplos;
}

function siguienteLetra(red, q, escrito) {
  const { p } = adelante(red, q, aContexto(red, escrito), escrito.length);
  return red.letras[p.indexOf(Math.max(...p))];
}

function generar(red, pregunta, maximo = topeRespuesta()) {
  const q = codificar(pregunta);
  let escrito = '';
  while (escrito.length < maximo) {
    const letra = siguienteLetra(red, q, escrito);
    if (letra === FIN) break;
    escrito += letra;
  }
  return escrito;
}

function empaquetarPlano(plano) {
  const bytes = new Uint8Array(Float32Array.from(plano).buffer);
  let texto = '';
  for (let i = 0; i < bytes.length; i += 32768) texto += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(texto);
}
function desempaquetarPlano(datos) {
  const bytes = Uint8Array.from(atob(datos), c => c.charCodeAt(0));
  return Array.from(new Float32Array(bytes.buffer));
}
function empaquetarMatriz(filas) {
  return { filas: filas.length, cols: filas[0] ? filas[0].length : 0, datos: empaquetarPlano(filas.flat()) };
}
function desempaquetarMatriz(m) {
  const plano = desempaquetarPlano(m.datos);
  return Array.from({ length: m.filas }, (_, i) => plano.slice(i * m.cols, (i + 1) * m.cols));
}
function empaquetarRed(red) {
  return {
    letras: red.letras, pasos: red.pasos,
    E: empaquetarMatriz(red.E), W1: empaquetarMatriz(red.W1), b1: empaquetarPlano(red.b1),
    W2: empaquetarMatriz(red.W2), b2: empaquetarPlano(red.b2)
  };
}
function desempaquetarRed(paq) {
  if (!paq) return null;
  if (!paq.W1 || !paq.W1.datos) return paq;
  return {
    letras: paq.letras, pasos: paq.pasos,
    E: desempaquetarMatriz(paq.E), W1: desempaquetarMatriz(paq.W1), b1: desempaquetarPlano(paq.b1),
    W2: desempaquetarMatriz(paq.W2), b2: desempaquetarPlano(paq.b2)
  };
}

function podarNeuronas(red, cuantasQuedan) {
  if (red.b1.length <= cuantasQuedan) return red;
  const influencia = red.b1.map((_, j) => red.W2.reduce((s, fila) => s + Math.abs(fila[j]), 0));
  const quedan = influencia.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0])
    .slice(0, cuantasQuedan).map(x => x[1]).sort((a, b) => a - b);
  return {
    letras: red.letras, pasos: red.pasos, E: red.E,
    W1: quedan.map(j => red.W1[j]), b1: quedan.map(j => red.b1[j]),
    W2: red.W2.map(fila => quedan.map(j => fila[j])), b2: red.b2
  };
}
