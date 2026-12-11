
const TOPE = 20;
const LADO = TOPE + 1;
const RESULTADOS = TOPE * 2;
const NEURONAS_SUMA = 48;

const fichas = n => Array.from({ length: LADO }, (_, i) => (i > 0 && i <= n ? 1 : 0));
const entradaSuma = (a, b) => fichas(a).concat(fichas(b));

function crearSumadora() {
  const m = (f, c, e) => Array.from({ length: f }, () => Array.from({ length: c }, () => (Math.random() * 2 - 1) * e));
  const examen = [];
  for (let i = 0; i < LADO * LADO; i++) if (Math.random() < 0.2) examen.push(i);
  return {
    W1: m(NEURONAS_SUMA, LADO * 2, 0.3), b1: new Array(NEURONAS_SUMA).fill(0),
    W2: m(RESULTADOS, NEURONAS_SUMA, 0.1), b2: new Array(RESULTADOS).fill(0),
    examen, pasos: 0, terminada: false
  };
}

function pensarSuma(s, x) {
  const h = s.W1.map((fila, j) => {
    let v = s.b1[j];
    for (let i = 0; i < x.length; i++) v += fila[i] * x[i];
    return Math.tanh(v);
  });
  const p = s.W2.map((fila, k) => {
    let v = s.b2[k];
    for (let j = 0; j < h.length; j++) v += fila[j] * h[j];
    return 1 / (1 + Math.exp(-v));
  });
  return { h, p };
}

function adivinarSuma(s, a, b) {
  const { p } = pensarSuma(s, entradaSuma(a, b));
  return {
    resultado: p.filter(v => v > 0.5).length,
    seguridad: Math.min(...p.map(v => Math.max(v, 1 - v)))
  };
}

function corregirSuma(s, x, correcta, ritmo) {
  const { h, p } = pensarSuma(s, x);
  const es = p.map((v, k) => v - (k < correcta ? 1 : 0));
  const eo = h.map((v, j) => {
    let t = 0;
    for (let k = 0; k < es.length; k++) t += es[k] * s.W2[k][j];
    return t * (1 - v * v);
  });
  const olvido = 1 - ritmo * 0.002;
  for (let k = 0; k < es.length; k++) {
    for (let j = 0; j < h.length; j++) s.W2[k][j] = s.W2[k][j] * olvido - ritmo * es[k] * h[j];
    s.b2[k] -= ritmo * es[k];
  }
  for (let j = 0; j < h.length; j++) {
    for (let i = 0; i < x.length; i++) s.W1[j][i] = s.W1[j][i] * olvido - ritmo * eo[j] * x[i];
    s.b1[j] -= ritmo * eo[j];
  }
}

function estudiarSuma(s, apartadas) {
  let i;
  do { i = Math.floor(Math.random() * LADO * LADO); } while (apartadas.has(i));
  const a = Math.floor(i / LADO), b = i % LADO;
  corregirSuma(s, entradaSuma(a, b), a + b, 0.08 / (1 + s.pasos / 60000));
  s.pasos++;
}

function notaSuma(s) {
  const apartadas = new Set(s.examen);
  const nota = { estudio: 0, totalEstudio: 0, examen: 0, totalExamen: 0, bien: [] };
  for (let i = 0; i < LADO * LADO; i++) {
    const a = Math.floor(i / LADO), b = i % LADO;
    const ok = adivinarSuma(s, a, b).resultado === a + b;
    nota.bien[i] = ok;
    if (apartadas.has(i)) { nota.totalExamen++; nota.examen += ok; }
    else { nota.totalEstudio++; nota.estudio += ok; }
  }
  return nota;
}
