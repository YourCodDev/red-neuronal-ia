const LADO_FOTO = 20;
const NEURONAS_FOTO = 96;
const topeFotos = () => sinTope(AJUSTES.maxFotos);

let fotos = [];
let ojo = null;

async function aPuntos(archivo) {
  const imagen = await createImageBitmap(archivo);
  const c = document.createElement('canvas');
  c.width = c.height = LADO_FOTO;
  const k = c.getContext('2d');
  const lado = Math.min(imagen.width, imagen.height);
  k.drawImage(imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO);
  const d = k.getImageData(0, 0, LADO_FOTO, LADO_FOTO).data;
  return btoa(String.fromCharCode(...d.filter((_, i) => i % 4 !== 3)));
}

const aNumeros = p => Float64Array.from(atob(p), c => c.charCodeAt(0) / 255 - 0.5);

function conFormas(rgb) {
  const lado = LADO_FOTO;
  const gris = new Float64Array(lado * lado);
  for (let i = 0; i < lado * lado; i++) gris[i] = (rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3;
  const bordes = new Float64Array(lado * lado);
  for (let f = 0; f < lado; f++) {
    for (let c = 0; c < lado; c++) {
      const aqui = gris[f * lado + c];
      const derecha = c + 1 < lado ? gris[f * lado + c + 1] : aqui;
      const abajo = f + 1 < lado ? gris[(f + 1) * lado + c] : aqui;
      bordes[f * lado + c] = Math.min(0.5, Math.abs(aqui - derecha) + Math.abs(aqui - abajo)) - 0.25;
    }
  }
  const salida = new Float64Array(rgb.length + bordes.length);
  salida.set(rgb, 0);
  salida.set(bordes, rgb.length);
  return salida;
}

function variar(x) {
  const dx = Math.floor(Math.random() * 5) - 2, dy = Math.floor(Math.random() * 5) - 2;
  const espejo = Math.random() < 0.5, luz = (Math.random() - 0.5) * 0.2;
  const v = new Float64Array(x.length);
  const dentro = n => Math.max(0, Math.min(LADO_FOTO - 1, n));
  for (let f = 0; f < LADO_FOTO; f++) {
    for (let c = 0; c < LADO_FOTO; c++) {
      const origen = (dentro(f + dy) * LADO_FOTO + dentro(espejo ? LADO_FOTO - 1 - c + dx : c + dx)) * 3;
      for (let k = 0; k < 3; k++) v[(f * LADO_FOTO + c) * 3 + k] = x[origen + k] + luz;
    }
  }
  return v;
}

function mirar(red, x) {
  const h = red.W1.map((fila, j) => {
    let s = red.b1[j];
    for (let i = 0; i < x.length; i++) s += fila[i] * x[i];
    return Math.tanh(s);
  });
  const z = red.W2.map((fila, k) => fila.reduce((s, w, j) => s + w * h[j], red.b2[k]));
  const max = Math.max(...z), e = z.map(v => Math.exp(v - max)), total = e.reduce((a, b) => a + b, 0);
  return { h, p: e.map(v => v / total) };
}

function corregirOjo(red, x, correcta, ritmo) {
  const { h, p } = mirar(red, x);
  const es = p.map((v, k) => v - (k === correcta ? 1 : 0));
  const eo = h.map((v, j) => es.reduce((s, e, k) => s + e * red.W2[k][j], 0) * (1 - v * v));
  es.forEach((e, k) => {
    h.forEach((v, j) => { red.W2[k][j] -= ritmo * e * v; });
    red.b2[k] -= ritmo * e;
  });
  eo.forEach((e, j) => {
    const fila = red.W1[j];
    for (let i = 0; i < x.length; i++) fila[i] -= ritmo * e * x[i];
    red.b1[j] -= ritmo * e;
  });
}

function entrenarOjo() {
  const nombres = [...new Set(fotos.map(f => f.n))];
  if (nombres.length < 2) { ojo = null; return; }
  const entradas = LADO_FOTO * LADO_FOTO * 3 + LADO_FOTO * LADO_FOTO;
  const al = e => (Math.random() * 2 - 1) * e;
  const red = {
    nombres,
    W1: Array.from({ length: NEURONAS_FOTO }, () => Float64Array.from({ length: entradas }, () => al(0.05))),
    b1: new Array(NEURONAS_FOTO).fill(0),
    W2: nombres.map(() => Array.from({ length: NEURONAS_FOTO }, () => al(0.1))),
    b2: new Array(nombres.length).fill(0)
  };
  const ejemplos = fotos.map(f => ({ x: aNumeros(f.p), k: nombres.indexOf(f.n) }));
  const pasos = Math.min(30000, Math.max(3000, fotos.length * 100));
  for (let i = 0; i < pasos; i++) {
    const e = ejemplos[Math.floor(Math.random() * ejemplos.length)];
    corregirOjo(red, conFormas(variar(e.x)), e.k, 0.01);
  }
  ojo = red;
}

async function reconocer(archivo) {
  const { p } = mirar(ojo, conFormas(aNumeros(await aPuntos(archivo))));
  const k = p.indexOf(Math.max(...p));
  return { nombre: ojo.nombres[k], seguridad: p[k] };
}

const cuantasPorNombre = () => [...new Set(fotos.map(f => f.n))]
  .map(n => `${n} (${fotos.filter(f => f.n === n).length})`).join(', ');

async function aprenderUnaFoto(nombre, archivo) {
  try {
    if (fotos.length < topeFotos()) {
      const p = await aPuntos(archivo);
      if (!fotos.some(f => f.p === p && f.n === nombre)) fotos.push({ n: nombre, p });
    }
  } catch {
    burbuja('No pude leer esa imagen.', 'nota');
    return;
  }
  entrenarOjo();
  anotar(`Me enseñaron una foto de "${nombre}" desde el chat.`);
  guardar();
  burbuja(ojo ? `Aprendido: esto es "${nombre}". Ya la reconozco.`
    : `Guardado. Para distinguir necesito fotos de al menos dos cosas distintas. Tengo: ${cuantasPorNombre()}.`, 'ia');
}

document.getElementById('fotoAprender').onclick = async () => {
  const nombre = document.getElementById('fotoNombre').value.trim().toLowerCase();
  const archivos = [...document.getElementById('fotoArchivos').files];
  if (!nombre || !archivos.length) return burbuja('Escribe qué es y elige una o varias fotos.', 'nota');
  let nuevas = 0;
  for (const archivo of archivos) {
    if (fotos.length >= topeFotos()) break;
    try {
      const p = await aPuntos(archivo);
      if (!fotos.some(f => f.p === p && f.n === nombre)) { fotos.push({ n: nombre, p }); nuevas++; }
    } catch { /* no era una imagen valida, se la salta */ }
  }
  document.getElementById('fotoArchivos').value = '';
  burbuja(`Estudiando ${nuevas} foto(s) de "${nombre}"…`, 'nota');
  await new Promise(r => setTimeout(r, 50));
  entrenarOjo();
  anotar(`Me enseñaron ${nuevas} foto(s) de "${nombre}".`);
  guardar();
  burbuja(ojo ? `Listo. Conozco: ${cuantasPorNombre()}.`
    : `Guardado. Para distinguir necesito fotos de al menos dos cosas. Tengo: ${cuantasPorNombre()}.`, 'ia');
};

document.getElementById('fotoPreguntar').onchange = async e => {
  const archivo = e.target.files[0];
  if (!archivo) return;
  e.target.value = '';
  if (!ojo) return burbuja('Hacen falta fotos de al menos dos cosas distintas.', 'ia');
  try {
    const r = await reconocer(archivo);
    const porciento = Math.round(r.seguridad * 100);
    burbuja(r.seguridad < 0.7 ? `Poca seguridad: se parece más a "${r.nombre}" (${porciento}%).`
      : `Creo que es "${r.nombre}" (${porciento}%).`, 'ia');
  } catch {
    burbuja('No pude abrir esa imagen.', 'nota');
  }
};
