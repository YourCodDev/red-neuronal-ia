
const crear = (tipo, clase, texto) => {
  const e = document.createElement(tipo);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
};

const principal = document.querySelector('main');
function abrirVista(cual) {
  principal.dataset.vista = cual;
  for (const b of $('pestanas').children) b.classList.toggle('activa', b.dataset.vista === cual);
  if (cual === 'red') { dibujar(); if (modo === 'red') graficaError(); }
}
for (const b of $('pestanas').children) b.onclick = () => abrirVista(b.dataset.vista);

const dibujarVisible = dibujar, curvaVisible = graficaError;
dibujar = () => { if (lienzo.clientWidth > 120 && lienzo.clientHeight > 120) dibujarVisible(); };
graficaError = () => { if ($('curva').clientWidth) curvaVisible(); };

let pasosCamino = null;

function paso(titulo) {
  const caja = crear('div', 'paso');
  caja.appendChild(crear('h3', '', titulo));
  $('traza').appendChild(caja);
  return caja;
}
const ponerFichas = (caja, lista) => {
  const fila = crear('div', 'fichas');
  for (const [texto, clase] of lista) fila.appendChild(crear('span', 'ficha ' + (clase || ''), texto));
  caja.appendChild(fila);
};
function barraDe(caja, nombre, valor) {
  const fila = crear('div', 'medida');
  fila.append(crear('span', '', nombre), crear('i'), crear('b', '', Math.round(valor * 100) + '%'));
  fila.children[1].style.setProperty('--v', Math.max(2, valor * 100) + '%');
  caja.appendChild(fila);
}

const PEDIDOS = { definicion: 'una definición', ejemplo: 'un ejemplo', utilidad: 'para qué sirve', como: 'cómo se usa', saludo: 'saludar', gracias: 'agradecer', despedida: 'despedirse', estado: 'saber cómo estoy', identidad: 'saber quién soy', capacidad: 'saber qué hago', operar: 'una operación de pensamiento', reentrenar: 'reentrenar con todo', afirmacion: 'decir que sí', negacion: 'decir que no', confusion: 'que no entendiste', mas: 'más sobre lo mismo', otro: 'otra cosa' };

function mostrarLectura(mensaje) {
  $('traza').textContent = '';
  const limpio = limpiar(mensaje);
  const dicho = sinMuletillas(limpio) || limpio;
  paso('1. Lo que escribiste').appendChild(crear('p', '', mensaje));
  const dos = paso('2. Lo limpio (sin tildes, signos ni muletillas)');
  dos.appendChild(crear('p', '', dicho || '(nada)'));
  const conocidas = vocabulario();
  const tres = paso('3. Miro cada palabra');
  ponerFichas(tres, dicho.split(' ').filter(Boolean).map(p => [p, DE_PEDIR.has(p) ? 'pide' : conocidas.has(p) ? 'conozco' : 'nueva']));
  tres.appendChild(crear('p', 'pista', 'Morado: sirve para pedir · Verde: palabra que he leído · Rojo: nunca la he visto'));

  if (oido && dicho) {
    const marcada = dicho.split(' ').map(p => (DE_PEDIR.has(p) ? p : 'tema')).filter((p, i, l) => p !== 'tema' || l[i - 1] !== 'tema').join(' ');
    const { p } = pensarIntencion(oido, rasgosDe(marcada));
    const cuatro = paso('4. Mi red de intención cree que quieres…');
    p.map((v, i) => [CLASES[i], v]).sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([c, v]) => barraDe(cuatro, PEDIDOS[c] || c, v));
  }
  const temas = dicho.split(' ').filter(p => p && !DE_PEDIR.has(p));
  const cercanas = modelo && temas.length ? parecidas(modelo, temas[temas.length - 1], 6) : [];
  if (cercanas.length) {
    const cinco = paso(`5. Mi red de palabras relaciona "${temas[temas.length - 1]}" con`);
    ponerFichas(cinco, cercanas.map(c => [`${c.p} ${Math.round(c.s * 100)}%`]));
  }
  pasosCamino = paso('6. Dónde busco la respuesta');
}

function anotarIntento(nombre, resultado) {
  if (!pasosCamino) return;
  const linea = crear('div', 'intento ' + (resultado ? 'si' : 'no'), (resultado ? '✔ ' : '✖ ') + nombre + (resultado ? ' → aquí respondí' : ''));
  pasosCamino.appendChild(linea);
}

function vigilar(original, nombre) {
  return function (...datos) {
    const r = original.apply(this, datos);
    if (r && typeof r.then === 'function') return r.then(v => { anotarIntento(nombre, v); return v; });
    anotarIntento(nombre, r);
    return r;
  };
}
revisarSuma = vigilar(revisarSuma, '¿Me afirmas una suma?');
responderCuenta = vigilar(responderCuenta, '¿Es una cuenta? (red de sumar)');
seguirHilo = vigilar(seguirHilo, '¿Sigues con lo anterior? ("más grande", "otro")');
consultar = vigilar(consultar, '¿Preguntas qué significa algo? (memoria o internet)');
responderPeticion = vigilar(responderPeticion, '¿Pides algo de un tema? (lo que me enseñaste)');
usarRazon = vigilar(usarRazon, '¿Es un dato o algo que deducir?');
revisarMemoria = vigilar(revisarMemoria, 'Reviso mi memoria sobre el tema');
recordar = vigilar(recordar, 'Busco en tus documentos');
ejemploDeDocumentos = vigilar(ejemploDeDocumentos, 'Copio un ejemplo de código de tus documentos');
buscarFuera = vigilar(buscarFuera, 'Busco en internet');

const conversarSinMirar = conversar;
conversar = async function (mensaje) {
  mostrarLectura(mensaje);
  const antes = $('chat').children.length;
  await conversarSinMirar(mensaje);
  const respuestas = [...$('chat').children].slice(antes + 1).filter(b => b.classList.contains('ia'));
  const fin = paso('7. Respuesta');
  fin.appendChild(crear('p', '', respuestas.length ? respuestas[respuestas.length - 1].textContent : 'No di ninguna respuesta.'));
  if (![...pasosCamino.children].some(c => c.classList.contains('si'))) {
    fin.appendChild(crear('p', 'pista', 'Salió de comparar tu frase con las preguntas que ya sé (la red de letras la escribe si la memorizó).'));
  }
  pasosCamino = null;
  $('traza').scrollTop = $('traza').scrollHeight;
};

let ultimoDibujo = 0;

function apuntar(texto) {
  if (texto.startsWith('Mirando la imagen')) return;
  const b = $('bitacora');
  if (b.firstElementChild && b.firstElementChild.classList.contains('pista')) b.textContent = '';
  const base = texto.replace(/^(Aprendiendo a ver letras:).*/, '$1').replace(/\d+/g, '#');
  const ultima = b.lastElementChild;
  if (ultima && ultima.dataset.base === base) ultima.textContent = texto;
  else {
    const linea = crear('div', 'linea', texto);
    linea.dataset.base = base;
    b.appendChild(linea);
  }
  b.scrollTop = b.scrollHeight;
}

const burbujaSinApuntar = burbuja;
burbuja = function (texto, quien) {
  if (quien === 'nota' && principal.dataset.vista === 'cargar') apuntar(texto);
  return burbujaSinApuntar(texto, quien);
};
const avisoSinApuntar = avisoPdf;
avisoPdf = function (texto) {
  apuntar(texto);
  avisoSinApuntar(texto);
};

function preparar(canvas, ancho, alto) {
  const e = Math.min(1, 900 / ancho, 900 / alto);
  canvas.width = Math.max(1, Math.round(ancho * e));
  canvas.height = Math.max(1, Math.round(alto * e));
  const k = canvas.getContext('2d');
  k.fillStyle = '#fff';
  k.fillRect(0, 0, canvas.width, canvas.height);
  return [k, e];
}

function rotular(k, x, y, w, h, letra) {
  k.strokeStyle = '#2563eb';
  k.lineWidth = 1;
  k.strokeRect(x, y, w, h);
  k.fillStyle = '#dc2626';
  k.font = `bold ${Math.max(9, Math.min(15, h))}px system-ui`;
  k.fillText(letra, x, Math.max(9, y - 1));
}

function verProceso(tipo, d) {
  if (tipo === 'pagina') {
    $('verTexto').textContent = d.texto || '(esta página no trae texto: miro sus figuras o imágenes)';
    $('tituloProceso').textContent = `Leyendo el texto: página ${d.n} de ${d.total}`;
    return;
  }
  if (tipo === 'imagenPdf') {
    $('proceso').classList.add('conImagen');
    const [k, e] = preparar($('verOriginal'), d.foto.width, d.foto.height);
    k.drawImage(d.foto, 0, 0, d.foto.width * e, d.foto.height * e);
    preparar($('verLetras'), d.foto.width, d.foto.height);
    $('pieOriginal').textContent = `Imagen ${d.n} de ${d.total}, de la página ${d.pagina}`;
    $('tituloProceso').textContent = 'Mirando una imagen del PDF';
    return;
  }
  $('proceso').classList.add('conImagen');
  if (tipo === 'dibujadas' && Date.now() - ultimoDibujo < 500) return;
  ultimoDibujo = Date.now();
  $('verTexto').textContent = d.texto || '(no vi letras)';

  if (tipo === 'imagen') {
    const { width: w, height: h } = d.original;
    const [ko, e] = preparar($('verOriginal'), w, h);
    ko.drawImage(d.original, 0, 0, w * e, h * e);
    const [k] = preparar($('verLetras'), w, h);
    const mascara = new ImageData(w, h);
    for (let i = 0; i < d.tinta.length; i++) mascara.data[i * 4 + 3] = d.tinta[i];
    const aparte = document.createElement('canvas');
    aparte.width = w;
    aparte.height = h;
    aparte.getContext('2d').putImageData(mascara, 0, 0);
    k.drawImage(aparte, 0, 0, w * e, h * e);
    for (const c of d.cajas) rotular(k, c.x * e, c.y * e, c.w * e, c.h * e, c.letra);
    $('pieLetras').textContent = `Separé la tinta del fondo y miré ${d.cajas.length} figuras`;
    return;
  }

  if (!d.cajas.length) return;
  const ancho = Math.max(...d.cajas.map(c => c.figura.x1)) + 20, alto = Math.max(...d.cajas.map(c => c.figura.y1)) + 20;
  const escala = 900 / Math.max(ancho, alto);
  for (const id of ['verOriginal', 'verLetras']) {
    const [k] = preparar($(id), ancho * escala, alto * escala);
    k.setTransform(escala, 0, 0, -escala, 0, $(id).height);
    k.fillStyle = '#111';
    for (const { figura } of d.cajas) {
      k.fill(new Path2D(figura.partes.map(s => (s.ops || []).map(([t, p]) => t + p.map(q => q.join(' ')).join(' ')).join('') + 'Z').join('')), 'evenodd');
    }
    k.setTransform(1, 0, 0, 1, 0, 0);
    if (id === 'verLetras') {
      for (const { figura: f, letra } of d.cajas) rotular(k, f.x0 * escala, $(id).height - f.y1 * escala, (f.x1 - f.x0) * escala, (f.y1 - f.y0) * escala, letra);
    }
  }
  $('pieOriginal').textContent = 'La página, dibujada con sus figuras';
  $('pieLetras').textContent = `Miré ${d.cajas.length} figuras: en rojo, la letra que reconoce mi red`;
  $('tituloProceso').textContent = 'Reconociendo letras dibujadas';
}

let lecturaEnMarcha = null;
function verLectura(textos, frases) {
  const caja = $('lectura');
  clearInterval(lecturaEnMarcha);
  caja.textContent = '';
  if (!frases.length) return;
  const titulo = crear('h3'), barra = crear('div'), frase = crear('p', 'frase'), palabras = crear('div');
  caja.append(titulo, barra, frase, palabras, crear('p', 'pista', 'Verde: palabra que guardo para buscar · Gris: relleno que no cuenta'));
  const total = frases.length;
  let i = 0;
  const mostrar = () => {
    const f = frases[i];
    titulo.textContent = `Leyendo frase ${i + 1} de ${total}`;
    barra.textContent = '';
    barraDe(barra, 'avance', (i + 1) / total);
    frase.textContent = f.frase;
    palabras.textContent = '';
    ponerFichas(palabras, limpiar(f.frase).split(' ').filter(Boolean).map(p => [p, p.length > 2 && !COMUNES.has(p) ? 'conozco' : 'relleno']));
    if (++i >= total) clearInterval(lecturaEnMarcha);
  };
  mostrar();
  lecturaEnMarcha = setInterval(mostrar, Math.max(10, AJUSTES.ritmo));
}

let reloj = null;
const estudiarSinMirar = estudiarLeido;
estudiarLeido = function (textos, mostrar = true) {
  const a = $('analisis');
  a.textContent = '';
  const frases = partirEnFrases(textos);
  const cuenta = new Map();
  for (const f of frases) for (const p of limpiar(f.frase).split(' ')) if (p.length > 3 && !COMUNES.has(p)) cuenta.set(p, (cuenta.get(p) || 0) + 1);
  const lecciones = sacarLecciones(textos);
  if (!mostrar) return estudiarSinMirar(textos);
  if (!cargando) { abrirVista('cargar'); $('proceso').classList.remove('conImagen'); }
  if (!$('proceso').classList.contains('conImagen')) $('verTexto').textContent = textos.map(t => t.texto).join('\n\n');
  $('tituloProceso').textContent = `Leí: ${textos.map(t => t.nombre).join(', ')}`;
  $('proceso').scrollTop = 0;
  verLectura(textos, frases);

  a.appendChild(crear('h3', '', 'Análisis'));
  ponerFichas(a, [[`${textos.length} documento(s)`], [`${frases.length} frases`], [`${cuenta.size} palabras distintas`], [`${lecciones.length} frases del tipo "X es…"`]]);
  a.appendChild(crear('h3', '', 'Palabras que más se repiten (de qué trata)'));
  const orden = [...cuenta].sort((x, y) => y[1] - x[1]).slice(0, 12);
  for (const [palabra, veces] of orden) {
    barraDe(a, palabra, veces / orden[0][1]);
    a.lastElementChild.lastElementChild.textContent = veces;
  }
  if (lecciones.length) {
    a.appendChild(crear('h3', '', 'Algunas definiciones que encontré'));
    for (const l of lecciones.slice(0, 5)) a.appendChild(crear('p', 'pista', `${l.q} → ${l.a}`));
  }
  const avance = crear('div');
  a.appendChild(avance);
  clearInterval(reloj);
  reloj = setInterval(() => {
    avance.textContent = '';
    avance.appendChild(crear('h3', '', 'Mi red de palabras'));
    if (lectora) barraDe(avance, `aprendiendo ${lectora.vocabulario.length} palabras`, avanceLectura);
    else {
      barraDe(avance, `ya relaciona ${modelo ? modelo.palabras.length : 0} palabras`, 1);
      clearInterval(reloj);
    }
  }, 500);
  return estudiarSinMirar(textos);
};

let cargando = false;
async function cargar(archivos) {
  if (!archivos.length) return;
  cargando = true;
  $('proceso').classList.remove('conImagen');
  $('lectura').textContent = '';
  $('tituloProceso').textContent = 'Leyendo…';
  abrirVista('cargar');
  $('analisis').textContent = '';
  $('verTexto').textContent = '—';
  for (const id of ['verOriginal', 'verLetras']) preparar($(id), 4, 3);
  $('soltar').classList.add('ocupado');
  try { await leerVarios(archivos); }
  finally {
    cargando = false;
    $('soltar').classList.remove('ocupado');
    if ($('tituloProceso').textContent === 'Leyendo…') $('tituloProceso').textContent = 'No guardé nada nuevo (mira los Pasos)';
  }
  const textos = archivos.filter(a => /\.txt$/i.test(a.name));
  if (textos.length && $('tituloProceso').textContent.startsWith('No guardé')) {
    const leidos = await Promise.all(textos.map(async a => ({ nombre: a.name, texto: await a.text() })));
    $('verTexto').textContent = leidos.map(l => l.texto).join('\n\n');
    $('tituloProceso').textContent = 'Este ya lo tenía guardado; así lo leo';
    verLectura(leidos, partirEnFrases(leidos));
  }
}
$('docArchivo').onchange = async e => {
  await cargar([...e.target.files]);
  e.target.value = '';
};
$('soltar').ondragover = e => { e.preventDefault(); $('soltar').classList.add('encima'); };
$('soltar').ondragleave = () => $('soltar').classList.remove('encima');
$('soltar').ondrop = e => {
  e.preventDefault();
  $('soltar').classList.remove('encima');
  cargar([...e.dataTransfer.files]);
};

let fotoPendiente = null;
let ultimaFotoVista = null;
let imagenTextoPendiente = null;
function burbujaFoto(archivo, quien) {
  const d = crear('div', 'burbuja ' + quien + ' burbuja-foto');
  const img = document.createElement('img');
  img.src = URL.createObjectURL(archivo);
  img.onload = () => URL.revokeObjectURL(img.src);
  d.appendChild(img);
  const chat = $('chat');
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d;
}
async function recibirFotoChat(archivo) {
  if (!archivo || !archivo.type.startsWith('image/')) return;
  if (imagenTextoPendiente) { burbuja('(Dejo sin guardar la lectura de la imagen anterior: llegó una foto nueva.)', 'nota'); imagenTextoPendiente = null; }
  if (fotoPendiente) { burbuja('(No alcancé a aprender la foto anterior: llegó otra antes de que me dijeras qué era.)', 'nota'); fotoPendiente = null; }
  burbujaFoto(archivo, 'tu');
  let textoLeido = null;
  try {
    const leido = await textoDeImagen(archivo, avisoPdf);
    if (leido && leido.length >= 15 && legible(leido)) textoLeido = leido;
  } catch {}
  if (textoLeido) {
    imagenTextoPendiente = { archivo, texto: textoLeido };
    burbuja(`Esto es lo que creo que dice (mi lectura letra por letra puede tener errores, sobre todo con fuentes raras o fotos inclinadas):\n\n${resumenSeguro(textoLeido, 400)}\n\n¿Está bien así? Responde "sí" para aprenderlo, o escríbeme el texto correcto y aprendo ese en su lugar.`, 'ia');
    return;
  }
  if (!ojo) {
    fotoPendiente = archivo;
    burbuja('No encontré texto que pueda leer en la foto, y todavía no conozco ninguna foto por su forma. Escribe qué es y la guardo.', 'ia');
    return;
  }
  try {
    const r = await reconocer(archivo);
    const porciento = Math.round(r.seguridad * 100);
    ultimaFotoVista = { archivo, nombre: r.nombre };
    if (r.seguridad < 0.7) fotoPendiente = archivo;
    burbuja((r.seguridad < 0.7
      ? `No estoy segura; se parece más a "${r.nombre}" (${porciento}%).`
      : `Creo que es "${r.nombre}" (${porciento}%).`) + ' Si me equivoco, dime qué es de verdad y lo corrijo.', 'ia');
  } catch {
    fotoPendiente = archivo;
    burbuja('No pude analizar la imagen. Escribe qué es y la guardo.', 'ia');
  }
}
$('mensaje').addEventListener('paste', e => {
  const archivo = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'))?.getAsFile();
  if (archivo) { e.preventDefault(); recibirFotoChat(archivo); }
});
$('chat').addEventListener('dragover', e => e.preventDefault());
$('chat').addEventListener('drop', e => {
  const archivo = [...(e.dataTransfer?.files || [])].find(a => a.type.startsWith('image/'));
  if (archivo) { e.preventDefault(); recibirFotoChat(archivo); }
});
const conversarSinFotos = conversar;
conversar = async function (mensaje) {
  if (imagenTextoPendiente) {
    const pendiente = imagenTextoPendiente;
    imagenTextoPendiente = null;
    burbuja(mensaje, 'tu');
    const limpio = limpiar(mensaje);
    const dicho = sinMuletillas(limpio) || limpio;
    const r = oido ? entender(oido, dicho) : null;
    if (r && r.pide === 'negacion') {
      burbuja('Entendido, no la guardo.', 'ia');
      return;
    }
    const textoFinal = (r && r.pide === 'afirmacion') || limpio.length < 4 ? pendiente.texto : mensaje.trim();
    const nombre = `imagen chat ${Date.now()}`;
    if (puedeGuardar) { try { await fetch('/libro', { method: 'POST', body: `${nombre}\n${textoFinal}` }); } catch {} }
    else documentosSesion.push({ nombre, texto: textoFinal });
    await leerLibros();
    estudiarLeido([{ nombre, texto: textoFinal }]);
    burbuja('Guardado. Ya puedes preguntar por lo que dice.', 'ia');
    return;
  }
  if (fotoPendiente) {
    const archivo = fotoPendiente;
    const limpio = limpiar(mensaje);
    const dicho = sinMuletillas(limpio) || limpio;
    const r = oido ? entender(oido, dicho) : null;
    const pareceEtiqueta = limpio.trim().split(' ').length <= 5
      && !/[?¿]|^(que|qué|cual|cuál|como|cómo|cuando|cuándo|donde|dónde|quien|quién|cuanto|cuánto)\b/.test(dicho);
    if (!pareceEtiqueta && r && r.pide !== 'otro' && r.seguridad >= 0.6) {
      fotoPendiente = null;
      ultimaFotoVista = null;
      return conversarSinFotos.call(this, mensaje);
    }
    fotoPendiente = null;
    burbuja(mensaje, 'tu');
    const nombre = limpio.trim();
    if (!nombre || nombre.split(' ').length > 5) {
      fotoPendiente = archivo;
      burbuja('Escribe en pocas palabras qué es la foto (por ejemplo: "router").', 'ia');
      return;
    }
    ultimaFotoVista = null;
    await aprenderUnaFoto(nombre, archivo);
    return;
  }
  if (ultimaFotoVista && oido) {
    const limpio = limpiar(mensaje);
    const dicho = sinMuletillas(limpio) || limpio;
    const r = entender(oido, dicho);
    if (r.pide === 'correccion' && r.seguridad >= 0.5 && r.tema.length) {
      const archivo = ultimaFotoVista.archivo;
      ultimaFotoVista = null;
      burbuja(mensaje, 'tu');
      await aprenderUnaFoto(r.tema.join(' '), archivo);
      return;
    }
  }
  return conversarSinFotos.call(this, mensaje);
};

const OPCIONES = [
  ['cadena', 'Palabras que aprende en cadena por cada búsqueda', 'Sin límite puede seguir horas. Va despacio porque Wikipedia lo exige.'],
  ['respuesta', 'Letras máximas de una respuesta que le enseñas', ''],
  ['frase', 'Letras que guarda de cada frase', ''],
  ['vocabulario', 'Palabras distintas que relaciona su red de palabras', 'Con muchas, tarda más en aprender y la memoria pesa más.'],
  ['lecciones', 'Definiciones que estudia cada vez que le das algo', 'También la frena el límite de letras de abajo.'],
  ['sentidos', 'Sentidos que trae de una palabra del Wikcionario', ''],
  ['frasesInternet', 'Frases que trae de Wikipedia', '0 trae toda la introducción.'],
  ['fuentesInternet', 'Fuentes distintas que combina por búsqueda', 'Junta Wikipedia, Wikcionario, DuckDuckGo y la web abierta en una sola respuesta. 0 combina todas las que encuentre (más lento).'],
  ['maxFotos', 'Fotos máximas que guarda para reconocer', 'Con muchas, tarda más en entrenar y la memoria pesa más. 0 = sin límite.'],
  ['ampliar', 'Frases que da cada vez que pides "amplía"', 'Con 0 las suelta todas de golpe; pueden ser cientos.'],
  ['letras', 'Letras de respuestas que estudia la red de letras', 'Si lo subes mucho, tarda muchísimo y puede escribir sin sentido (entonces responde con lo guardado).'],
  ['neuronas', 'Neuronas máximas de la red de letras', 'Más neuronas: más lenta.'],
  ['minVeces', 'Veces que debe ver una palabra para aprenderla', 'Con 1 aprende todas, también las erratas.'],
  ['vueltas', 'Veces que repasa los documentos', 'Más repasos: tarda más.'],
  ['ritmo', 'Milisegundos por frase en la animación de lectura', 'Menos = más rápida.']
];

function pintarAjustes() {
  const lista = $('listaAjustes');
  lista.textContent = '';
  for (const [clave, nombre, aviso] of OPCIONES) {
    const fila = crear('label', 'ajuste');
    const texto = crear('span', '', nombre);
    if (aviso) texto.appendChild(crear('small', '', aviso));
    const campo = crear('input');
    campo.type = 'number';
    campo.min = '0';
    campo.value = AJUSTES[clave];
    campo.onchange = () => {
      AJUSTES[clave] = Math.max(0, Math.floor(Number(campo.value) || 0));
      campo.value = AJUSTES[clave];
      guardar();
      $('avisoAjustes').textContent = 'Guardado. Se aplica a lo que haga desde ahora.';
    };
    fila.append(texto, campo);
    lista.appendChild(fila);
  }
}
pintarAjustes();
$('pararCadena').onclick = () => {
  $('avisoAjustes').textContent = encadenando ? 'Deteniendo la cadena; guardo lo aprendido.' : 'No hay ninguna cadena en marcha.';
  detenerCadena = true;
};
$('podarRed').onclick = () => {
  if (!red || red.b1.length <= 2500) {
    $('avisoAjustes').textContent = 'La red ya está en un tamaño manejable; no hay nada que recortar.';
    return;
  }
  const antes = red.b1.length;
  turno++;
  red = podarNeuronas(red, 2500);
  nuevasDesde = red.b1.length;
  if (typeof contadores === 'function') contadores();
  guardar();
  $('avisoAjustes').textContent = `Recortada: tenía ${antes.toLocaleString('es')} neuronas, ahora tiene ${red.b1.length.toLocaleString('es')}. Ninguna pregunta, respuesta, palabra ni hecho aprendido se tocó.`;
};
