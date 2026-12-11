
const DIM_PALABRA = 48;
const CUBOS = 12000;

const COMUNES = new Set(('de la que el en y a los del se las por un para con no una su al lo como mas pero sus le ya o este si porque esta entre ' +
  'cuando muy sin sobre tambien me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mi antes ' +
  'algunos que unos yo otro otras otra el tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros es son ser ' +
  'puede pueden cada asi vez solo si ver podemos hacer tiene tienen the of and to in is for').split(' '));

const trozosDe = palabra => {
  const t = '<' + palabra + '>', salida = [];
  for (let n = 3; n <= 5; n++) {
    for (let i = 0; i + n <= t.length; i++) {
      let h = 2166136261;
      for (let k = i; k < i + n; k++) h = Math.imul(h ^ t.charCodeAt(k), 16777619);
      salida.push((h >>> 0) % CUBOS);
    }
  }
  return salida;
};

function crearLectora(documentos, previo) {
  const frases = [];
  const cuenta = new Map();
  for (const { texto } of documentos) {
    for (const f of unirLineas(texto).split(/[.!?:;\n]+/)) {
      const palabras = limpiar(f).split(' ').filter(p => p.length > 2 && p.length < 25 && !/\d/.test(p) && !COMUNES.has(p));
      if (palabras.length < 3) continue;
      frases.push(palabras);
      for (const p of palabras) cuenta.set(p, (cuenta.get(p) || 0) + 1);
    }
  }
  const nuevas = [...cuenta].filter(x => x[1] >= Math.max(1, AJUSTES.minVeces)).sort((a, b) => b[1] - a[1]).slice(0, sinTope(AJUSTES.vocabulario)).map(x => x[0]);
  const delAntes = previo ? previo.palabras.filter(p => !nuevas.includes(p)) : [];
  const vocabulario = nuevas.concat(delAntes);
  const indice = new Map(vocabulario.map((p, i) => [p, i]));
  const textos = frases.map(f => f.map(p => indice.get(p)).filter(i => i !== undefined)).filter(f => f.length > 1);
  const total = textos.reduce((s, f) => s + f.length, 0);
  if (vocabulario.length < 50) return null;

  const sorteo = [];
  const pesos = vocabulario.map(p => Math.pow(cuenta.get(p) || 1, 0.75));
  const suma = pesos.reduce((a, b) => a + b, 0);
  pesos.forEach((peso, i) => { for (let k = Math.ceil(peso / suma * 100000); k > 0; k--) sorteo.push(i); });

  const alAzar = n => Float32Array.from({ length: n }, () => (Math.random() - 0.5) / DIM_PALABRA);
  return {
    vocabulario, indice, textos, total, sorteo,
    deAntes: new Set(delAntes),
    veces: vocabulario.map(p => cuenta.get(p) || 1),
    trozos: vocabulario.map(trozosDe),
    propia: alAzar(vocabulario.length * DIM_PALABRA),
    deTrozo: alAzar(CUBOS * DIM_PALABRA),
    contexto: new Float32Array(vocabulario.length * DIM_PALABRA),
    vuelta: 0, frase: 0, leidas: 0, terminada: textos.length === 0
  };
}

function vectorDe(red, i, v) {
  const trozos = red.trozos[i];
  for (let d = 0; d < DIM_PALABRA; d++) v[d] = red.propia[i * DIM_PALABRA + d];
  for (const t of trozos) for (let d = 0; d < DIM_PALABRA; d++) v[d] += red.deTrozo[t * DIM_PALABRA + d];
  for (let d = 0; d < DIM_PALABRA; d++) v[d] /= trozos.length + 1;
  return v;
}

const _v = new Float32Array(DIM_PALABRA), _g = new Float32Array(DIM_PALABRA);

function aprenderPar(red, centro, vecina, ritmo) {
  vectorDe(red, centro, _v);
  _g.fill(0);
  for (let n = 0; n < 5; n++) {
    const otra = n === 0 ? vecina : red.sorteo[Math.floor(Math.random() * red.sorteo.length)];
    if (n && otra === vecina) continue;
    const base = otra * DIM_PALABRA;
    let s = 0;
    for (let d = 0; d < DIM_PALABRA; d++) s += _v[d] * red.contexto[base + d];
    const g = ((n === 0 ? 1 : 0) - 1 / (1 + Math.exp(-s))) * ritmo;
    for (let d = 0; d < DIM_PALABRA; d++) {
      _g[d] += g * red.contexto[base + d];
      red.contexto[base + d] += g * _v[d];
    }
  }
  for (let d = 0; d < DIM_PALABRA; d++) red.propia[centro * DIM_PALABRA + d] += _g[d];
  for (const t of red.trozos[centro]) for (let d = 0; d < DIM_PALABRA; d++) red.deTrozo[t * DIM_PALABRA + d] += _g[d];
}

function leerUnRato(red, milisegundos) {
  const inicio = Date.now();
  while (!red.terminada && Date.now() - inicio < milisegundos) {
    for (let lote = 0; lote < 20 && !red.terminada; lote++) {
      const avance = red.leidas / (red.total * Math.max(1, AJUSTES.vueltas));
      const ritmo = 0.08 * Math.max(0.05, 1 - avance);
      const f = red.textos[red.frase].filter(i => Math.random() < Math.sqrt(red.total * 0.0005 / red.veces[i]) + red.total * 0.0005 / red.veces[i]);
      for (let c = 0; c < f.length; c++) {
        const ancho = 1 + Math.floor(Math.random() * 4);
        for (let j = Math.max(0, c - ancho); j <= Math.min(f.length - 1, c + ancho); j++) {
          if (j !== c) aprenderPar(red, f[c], f[j], ritmo);
        }
      }
      red.leidas += red.textos[red.frase].length;
      if (++red.frase >= red.textos.length) {
        red.frase = 0;
        red.terminada = ++red.vuelta >= Math.max(1, AJUSTES.vueltas);
      }
    }
  }
  return Math.min(1, red.leidas / (red.total * Math.max(1, AJUSTES.vueltas)));
}

function resumirLectora(red) {
  const n = red.vocabulario.length;
  const vectores = red.vocabulario.map((_, i) => vectorDe(red, i, new Float32Array(DIM_PALABRA)));
  const media = new Float32Array(DIM_PALABRA);
  for (const v of vectores) for (let d = 0; d < DIM_PALABRA; d++) media[d] += v[d] / n;
  for (const v of vectores) {
    for (let d = 0; d < DIM_PALABRA; d++) v[d] -= media[d];
    const largo = Math.hypot(...v) || 1;
    for (let d = 0; d < DIM_PALABRA; d++) v[d] /= largo;
  }
  return { palabras: red.vocabulario, vectores };
}

function empaquetar(modelo, huella) {
  const bytes = new Uint8Array(modelo.palabras.length * DIM_PALABRA);
  modelo.vectores.forEach((v, i) => v.forEach((x, d) => { bytes[i * DIM_PALABRA + d] = Math.round(x * 127) & 255; }));
  let texto = '';
  for (let i = 0; i < bytes.length; i += 32768) texto += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { huella, palabras: modelo.palabras, datos: btoa(texto) };
}

function desempaquetar(guardado) {
  const bytes = Int8Array.from(atob(guardado.datos), c => c.charCodeAt(0));
  return {
    palabras: guardado.palabras,
    vectores: guardado.palabras.map((_, i) => Float32Array.from(bytes.subarray(i * DIM_PALABRA, (i + 1) * DIM_PALABRA), x => x / 127))
  };
}

function vectorDeTexto(modelo, indice, texto) {
  const v = new Float32Array(DIM_PALABRA);
  let n = 0;
  for (const p of limpiar(texto).split(' ')) {
    const i = COMUNES.has(p) ? undefined : indice.get(p);
    if (i === undefined) continue;
    for (let d = 0; d < DIM_PALABRA; d++) v[d] += modelo.vectores[i][d];
    n++;
  }
  const largo = Math.hypot(...v) || 1;
  for (let d = 0; d < DIM_PALABRA; d++) v[d] /= largo;
  return { v, n };
}

function parecidas(modelo, palabra, cuantas = 8) {
  const i = modelo.palabras.indexOf(palabra);
  if (i < 0) return [];
  const a = modelo.vectores[i];
  return modelo.vectores
    .map((v, j) => ({ p: modelo.palabras[j], s: v.reduce((s, x, d) => s + x * a[d], 0) }))
    .filter(x => x.p !== palabra)
    .sort((x, y) => y.s - x.s)
    .slice(0, cuantas);
}
