
const COSAS = 6;
const TAM_ENTRADA = COSAS * COSAS + COSAS * 2;
const CAPAS = [TAM_ENTRADA, 64, 64, 1];

const TAREAS = [
  { id: 'orden', titulo: '1. Ordenar', nombres: ['Ana', 'Luis', 'Eva', 'Juan', 'Rosa', 'Pedro'] },
  { id: 'cadena', titulo: '2. Cadenas largas', nombres: ['Ana', 'Luis', 'Eva', 'Juan', 'Rosa', 'Pedro'] },
  { id: 'grupo', titulo: '3. Pertenencia', nombres: ['dax', 'mip', 'lun', 'zor', 'pek', 'tul'] }
];

const alAzar = n => Math.floor(Math.random() * n);
const mezclar = lista => {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = alAzar(i + 1);
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
};

function crearCaso(tarea) {
  const orden = mezclar([...Array(COSAS).keys()]);
  let datos, usados;
  if (tarea === 'grupo') {
    const [a, b, c, d, e] = orden;
    datos = [[a, b], [b, e], [c, d], [d, e]];
    usados = [a, b, c, d, e];
  } else {
    usados = orden.slice(0, tarea === 'orden' ? 3 : 4 + alAzar(2));
    datos = usados.slice(1).map((v, i) => [usados[i], v]);
  }
  const llega = (x, y) => datos.some(([p, q]) => p === x && (q === y || llega(q, y)));
  const quiero = Math.random() < 0.5;
  const pares = [];
  for (const x of usados) for (const y of usados) if (x !== y && llega(x, y) === quiero) pares.push([x, y]);
  const [x, y] = pares[alAzar(pares.length)];
  mezclar(datos);
  const clave = datos.map(d => d.join('>')).sort().join() + '?' + x + '>' + y;
  return { datos, x, y, si: quiero ? 1 : 0, clave };
}

function aEntrada(caso) {
  const v = new Float64Array(TAM_ENTRADA);
  for (const [a, b] of caso.datos) v[a * COSAS + b] = 1;
  v[COSAS * COSAS + caso.x] = 1;
  v[COSAS * COSAS + COSAS + caso.y] = 1;
  return v;
}

function crearDeductora(tarea) {
  const pesos = [], sesgos = [];
  for (let c = 0; c < CAPAS.length - 1; c++) {
    const escala = Math.sqrt(2 / CAPAS[c]);
    pesos.push(Array.from({ length: CAPAS[c + 1] * CAPAS[c] }, () => (Math.random() * 2 - 1) * escala));
    sesgos.push(new Array(CAPAS[c + 1]).fill(0));
  }
  const examen = new Map();
  const cuantos = tarea === 'orden' ? 150 : 500;
  while (examen.size < cuantos) {
    const caso = crearCaso(tarea);
    examen.set(caso.clave, caso);
  }
  return { tarea, pesos, sesgos, examen: [...examen.values()], pasos: 0, terminada: false };
}

function pensarDeduccion(red, entrada) {
  const capas = [entrada];
  for (let c = 0; c < red.pesos.length; c++) {
    const x = capas[c], w = red.pesos[c], ultima = c === red.pesos.length - 1;
    const salida = new Float64Array(CAPAS[c + 1]);
    for (let j = 0; j < salida.length; j++) {
      let s = red.sesgos[c][j];
      for (let i = 0, base = j * x.length; i < x.length; i++) s += w[base + i] * x[i];
      salida[j] = ultima ? 1 / (1 + Math.exp(-s)) : s > 0 ? s : s * 0.05;
    }
    capas.push(salida);
  }
  return capas;
}

function corregirDeduccion(red, caso, ritmo) {
  const capas = pensarDeduccion(red, aEntrada(caso));
  let error = Float64Array.of(capas[capas.length - 1][0] - caso.si);
  for (let c = red.pesos.length - 1; c >= 0; c--) {
    const x = capas[c], w = red.pesos[c];
    const anterior = new Float64Array(x.length);
    for (let j = 0; j < error.length; j++) {
      const e = error[j], base = j * x.length;
      for (let i = 0; i < x.length; i++) {
        anterior[i] += e * w[base + i];
        w[base + i] -= ritmo * (e * x[i] + 0.0001 * w[base + i]);
      }
      red.sesgos[c][j] -= ritmo * e;
    }
    if (c) for (let i = 0; i < x.length; i++) anterior[i] *= x[i] > 0 ? 1 : 0.05;
    error = anterior;
  }
}

function estudiarDeduccion(red, apartados) {
  let caso;
  do { caso = crearCaso(red.tarea); } while (apartados.has(caso.clave));
  corregirDeduccion(red, caso, 0.02 / (1 + red.pasos / 400000));
  red.pasos++;
}

const responderDeduccion = (red, caso) => {
  const capas = pensarDeduccion(red, aEntrada(caso));
  return capas[capas.length - 1][0];
};

const acierta = (red, c) => (responderDeduccion(red, c) > 0.5 ? 1 : 0) === c.si;
const porciento = (red, casos) => casos.filter(c => acierta(red, c)).length / casos.length;
const notaDeduccion = red => porciento(red, red.examen);

const sinDatoDirecto = red => red.examen.filter(c => !c.datos.some(([a, b]) => (a === c.x && b === c.y) || (a === c.y && b === c.x)));
