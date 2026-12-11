
const VACIAS = new Set(('que como cual cuales quien donde cuando para por con sin los las del una uno unos unas ' +
  'este esta esto ese esa eso son sirve hace tiene puede sobre sabes dime explica explicame hablame').split(' '));

const claves = texto => [...new Set(limpiar(texto).split(' ')
  .filter(p => p.length > 2 && !VACIAS.has(p))
  .map(p => singular(p)))];

const esPdfCrudo = texto => /%PDF-\d|\bendobj\b|\bendstream\b/.test(texto);

const unirLineas = texto => texto.replace(/\r/g, '')
  .replace(/-\n(?=\p{Ll})/gu, '')
  .replace(/([^\n.!?:])\n(?!\s*\n|\s*(tu|tú|ia)\s*:)/giu, '$1 ');

function partirEnFrases(documentos) {
  const frases = [];
  for (const { nombre, texto } of documentos) {
    for (const f of unirLineas(texto).split(/(?<=[.!?])\s+|\n+/)) {
      const frase = f.trim();
      if (frase.length >= 15 && !/^(tu|tú|ia)\s*:/i.test(frase)) {
        frases.push({ nombre, frase: frase.slice(0, sinTope(AJUSTES.frase)), palabras: new Set(claves(frase)) });
      }
    }
  }
  return frases;
}

function temasDe(frases, maxDocumentos = 12) {
  const porDoc = new Map();
  for (const f of frases) {
    const doc = f.nombre.replace(/\.txt$/, '');
    if (!porDoc.has(doc)) porDoc.set(doc, new Map());
    const cuenta = porDoc.get(doc);
    for (const p of f.palabras) cuenta.set(p, (cuenta.get(p) || 0) + 1);
  }
  const peso = cuenta => [...cuenta.values()].reduce((a, b) => a + b, 0);
  return [...porDoc].sort((a, b) => peso(b[1]) - peso(a[1])).slice(0, maxDocumentos).flatMap(([doc, cuenta]) => [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([palabra]) => ({ s: doc, r: 'habla de', o: palabra })));
}

function casiIgual(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1)
    || a.slice(i + 1) === b.slice(i)
    || a.slice(i) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function corregirDedo(frase, conocidas) {
  return frase.split(' ').map(p => {
    if (p.length < 2 || (typeof DE_PEDIR !== 'undefined' && DE_PEDIR.has(p))) return p;
    if (typeof LENGUAJES !== 'undefined' && LENGUAJES.has(p)) return p;
    const freq = conocidas.get(p) || 0;
    if (freq > 2) return p;
    const fijo = { ph: 'php', pnp: 'php', phpp: 'php', php3: 'php', phppp: 'php',
      crua: 'crud', crudd: 'crud', ht: 'html', cs: 'css', pym: 'python',
      xammp: 'xampp', xamm: 'xampp', xamp: 'xampp', xampps: 'xampp',
      logika: 'logica', analisa: 'analizar', kontesta: 'contesta',
      compl: 'completo', complto: 'completo', cornpleto: 'completo', cornpleta: 'completa',
      cornpletar: 'completar', prog: 'programa', ejem: 'ejemplo' }[p];
    if (fijo && conocidas.has(fijo)) return fijo;
    const min = Math.min(4, Math.max(2, p.length));
    const candidatos = [...conocidas.keys()].filter(c => c !== p && c.length >= min
      && (conocidas.get(c) || 0) >= Math.max(4, freq * 4)
      && casiIgual(p, c));
    return candidatos.sort((a, b) => conocidas.get(b) - conocidas.get(a))[0] || p;
  }).join(' ');
}

function buscarEnDocumentos(frases, pregunta) {
  const buscadas = claves(pregunta);
  if (!buscadas.length) return [];
  const peso = new Map(buscadas.map(p => [p, Math.log(1 + frases.length / (1 + frases.filter(f => f.palabras.has(p)).length))]));
  const total = buscadas.reduce((s, p) => s + peso.get(p), 0);
  return frases
    .map(f => ({ ...f, puntos: buscadas.reduce((s, p) => s + (f.palabras.has(p) ? peso.get(p) : 0), 0) / total }))
    .filter(f => f.puntos >= 0.6)
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, 2);
}

const INTENCIONES = [
  { pide: /\bpara que\b|\bsirve\b|\bse usa\b/, vale: /sirve|se usa|se utiliza|permite|disenad|destinad|orientad|pensad|para (realizar|tareas|hacer)/ },
  { pide: /\bse basa\b|\bbasad[oa]\b/, vale: /basad|se basa|derivad|deriva de/ },
  { pide: /\binstala\w*/, vale: /instal/ },
  { pide: /\bquien (creo|hizo|desarrollo|mantiene)\b/, vale: /desarrollad|cread|mantenid|mantiene|desarrolla/ },
  { pide: /\bque (es|son)\b|\bdefine\b/, vale: null, definicion: true }
];
const RELLENO = /\b(para que|sirve|se usa|se basa|basad[oa]|instala\w*|se|como|quien|creo|hizo|desarrollo|mantiene|que|es|son|define|en|el|la|los|las|un|una|de|del|y)\b/g;

const esFraseLimpia = f => f.length >= 25 && f.length <= 320
  && !/@|https?:|www\.|\.{4}|isbn|copyright|derechos reservados|\bpag\b/i.test(f)
  && !/Ã|Â|�/.test(f)
  && (f.match(/\d+/g) || []).length <= 3 && !/^\d/.test(f) && /[.!?]$/.test(f);

function contestar(frases, pregunta) {
  const limpia = limpiar(pregunta);
  const intencion = INTENCIONES.find(i => i.pide.test(limpia));
  const tema = claves(limpia.replace(RELLENO, ' '));
  if (!tema.length) return { frase: null, conozco: false };
  const langPedido = typeof lenguajeDe !== 'undefined' ? lenguajeDe(limpia) : null;
  const delTema = frases.filter(f => tema.every(p => f.palabras.has(p))
    && (!langPedido || !f.deRespuesta || !f.lang || f.lang === langPedido));
  const opciones = delTema.filter(f => f.deRespuesta || esFraseLimpia(f.frase)).map(f => {
    const texto = limpiar(f.frase);
    const define = new RegExp('^(el |la |un |una )?' + tema[0] + '\\w*( \\w+){0,3} (es|son) ').test(texto);
    if (intencion && intencion.definicion && !define) return null;
    if (intencion && intencion.vale && !intencion.vale.test(texto)) return null;
    const antes = texto.split(/ (?:es|son) /)[0].split(' ').length;
    const puntos = (define ? 5 : 0) + (f.deRespuesta ? 3 : 0) + (f.nombre === tema.join(' ') ? 4 : 0) - (define ? antes * 0.6 : 0)
      + (texto.indexOf(tema[0]) >= 0 && texto.indexOf(tema[0]) < 30 ? 2 : 0) - f.frase.length / 200;
    return { f, puntos };
  }).filter(Boolean).sort((a, b) => b.puntos - a.puntos);
  return { frase: opciones.length ? opciones[0].f : null, conozco: delTema.length > 0, tema: tema.join(' ') };
}
const APARTADOS = [
  { titulo: 'Qué es', max: 1, vale: null },
  { titulo: 'Para qué sirve', max: 2, vale: /sirve|se usa|se utiliza|permite|disenad|destinad|orientad|pensad|para (realizar|tareas)/ },
  { titulo: 'En qué se basa', max: 1, vale: /basad|se basa|derivad|deriva de/ },
  { titulo: 'Versiones o tipos', max: 3, vale: /\bversion|\bedicion|\bvariante|\btipos? de\b|\bmodalidad/ }
];

const pareceMenu = f => (f.match(/(^| )\p{Lu}/gu) || []).length > f.split(' ').length * 0.22 && f.length > 60;
const SIN_SUJETO = /^(permiten?|esto|esta|este|estos|ademas|tambien|sin embargo|por |asi |he |hemos )/;

const repetida = (a, b) => {
  const comunes = [...a.palabras].filter(p => b.palabras.has(p)).length;
  return comunes / Math.min(a.palabras.size, b.palabras.size) > 0.7;
};

function componer(frases, tema) {
  const define = new RegExp('^(el |la |un |una )?' + tema[0] + '\\w*( \\w+){0,2} (es|son) (un|una|el|la) ');
  const candidatas = frases
    .filter(f => tema.every(p => f.palabras.has(p)))
    .filter(f => f.deRespuesta ? /[.!?]$/.test(f.frase) : esFraseLimpia(f.frase) && /^\p{Lu}/u.test(f.frase))
    .map(f => {
      const texto = limpiar(f.frase);
      const donde = texto.indexOf(tema[0]);
      const sujeto = texto.split(/ (?:es|son) /)[0].split(' ').length;
      const propia = f.nombre === tema.join(' ') ? 6 : 0;
      return { ...f, texto, puntos: propia + (f.deRespuesta ? 5 : 0) + (donde >= 0 && donde < 40 ? 2 : 0) - Math.min(sujeto, 8) * 0.5 - f.frase.length / 400 };
    })
    .filter(f => f.deRespuesta || (f.texto.indexOf(tema[0]) >= 0 && f.texto.indexOf(tema[0]) < 60))
    .filter(f => new RegExp('^(el |la |los |las |un |una )?' + tema[0]).test(f.texto))
    .filter(f => f.nombre === tema.join(' ') || (f.frase.length <= 230 && !pareceMenu(f.frase) && !SIN_SUJETO.test(f.texto)))
    .sort((a, b) => b.puntos - a.puntos);

  const usadas = [];
  const partes = [];
  for (const apartado of APARTADOS) {
    const elegidas = [];
    for (const f of candidatas) {
      if (elegidas.length >= apartado.max) break;
      const sirve = apartado.vale ? apartado.vale.test(f.texto) : define.test(f.texto);
      if (sirve && !usadas.some(u => repetida(u, f))) { elegidas.push(f); usadas.push(f); }
    }
    if (elegidas.length) partes.push(apartado.titulo + ':\n' + elegidas.map(f => f.frase).join('\n'));
  }
  return partes.join('\n\n');
}
const CON_TILDE = { a: 'á', e: 'é', i: 'í', 'ı': 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' };
const DE_MAC = { '‡': 'á', 'Ž': 'é', '’': 'í', '—': 'ó', 'œ': 'ú', '–': 'ñ' };

function repararMojibake(texto) {
  if (!/Ã|Â/.test(texto)) return texto;
  return texto.replace(/[\u0080-ÿ]+/g, tramo => {
    if (!/Ã|Â/.test(tramo)) return tramo;
    try {
      const bytes = Uint8Array.from(tramo, c => c.charCodeAt(0) & 0xFF);
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch { return tramo; }
  });
}

function arreglarTexto(texto) {
  let t = repararMojibake(texto);
  if (/\p{Ll}[Ž‡]\p{Ll}|(^|\s)¥\s/u.test(t)) {
    t = t.replace(/(?<=\p{L})[‡Ž’—œ–](?=\p{Ll})/gu, c => DE_MAC[c])
      .replace(/¥\s*/g, '\n');
  }
  return t.replace(/(?: ́|´|¶) ?([aeiouıAEIOU])/g, (_, v) => CON_TILDE[v])
    .replace(/(?: ̃|˜) ?n/g, 'ñ')
    .normalize('NFC');
}


const ENCARGOS = [
  { tipo: 'buscar', siempre: true, pide: /^(?:busca(?:me)?(?: en internet)?|buscame|consultame|consulta(?: en internet)?|averigua|investiga|googlea)\s+(.+)$/ },
  { tipo: 'significado', siempre: true, pide: /^(?:que significa|que quiere decir|significado de|significado|define|definicion de)\s+(.+)$/ },
  { tipo: 'quien', siempre: true, pide: /^(?:quien es|quien fue|quien era|de quien es)\s+(.+)$/ },
  { tipo: 'donde', siempre: true, pide: /^(?:donde esta|donde queda|donde nacio|donde murio|donde se encuentra)\s+(.+)$/ },
  { tipo: 'cuando', siempre: true, pide: /^(?:cuando nacio|cuando murio|cuando fue|cuando ocurrio|cuando paso)\s+(.+)$/ },
  { tipo: 'como', siempre: false, pide: /^(?:como funciona|como se usa|como se hace|como se instala)\s+(.+)$/ },
  { tipo: 'definicion', siempre: false, pide: /^(?:que es|que son|que viene siendo)\s+(.+)$/ }
];

const ARTICULO_TEMA = /^(?:(?:la|el|los|las|un|una|unos|unas)\s+)?(?:palabra\s+)?/;
const NO_TEMA = /^(?:eso|esto|ese|esa|este|esta|aquello|que|tu|mi|yo|lo|algo|nada|todo)$/;

function preguntaDeInternet(frase) {
  for (const { pide, tipo, siempre } of ENCARGOS) {
    const m = frase.match(pide);
    if (!m) continue;
    const tema = m[1].trim().replace(ARTICULO_TEMA, '').replace(/\s+/g, ' ').trim();
    const palabras = tema.split(' ');
    if (!tema || tema.length > 60 || /\d/.test(tema) || palabras.length > 6) continue;
    if (palabras.some(p => NO_TEMA.test(p))) continue;
    return { tema, tipo, siempre };
  }
  return null;
}
const preguntaDeSignificado = preguntaDeInternet;

async function pedirWiki(sitio, datos) {
  const url = `https://${sitio}/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...datos });
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!r.ok) throw new Error('sin respuesta');
  return (await r.json()).query || {};
}

const sinAclaracion = titulo => limpiar(titulo.replace(/\(.*\)/, ''));

async function paginaWiki(sitio, tema, escrito, extra) {
  const hallados = (await pedirWiki(sitio, { list: 'search', srsearch: escrito, srlimit: '8', srprop: '' })).search || [];
  const iguales = hallados.map(h => h.title).filter(t => sinAclaracion(t) === tema);
  const titulo = iguales.find(t => t.toLowerCase() === escrito) || iguales[0]
    || (sitio.includes('wikipedia') ? escrito : null);
  if (!titulo) return null;
  const pagina = ((await pedirWiki(sitio, { prop: 'extracts', explaintext: '1', redirects: '1', titles: titulo, ...extra })).pages || [])[0];
  return pagina && pagina.extract ? { titulo: pagina.title, texto: pagina.extract } : null;
}

async function resumenDuckDuckGo(escrito) {
  const url = 'https://api.duckduckgo.com/?' + new URLSearchParams({
    q: escrito, format: 'json', no_html: '1', skip_disambig: '1', kl: 'es-es'
  });
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!r.ok) return null;
  const j = await r.json();
  let texto = String(j.AbstractText || j.Answer || '').replace(/\s+/g, ' ').trim();
  if (texto.length < 30) return null;
  if (AJUSTES.frasesInternet > 0) {
    const frases = texto.match(/[^.]+(?:\.(?!\s+\p{Lu})[^.]*)*\.?/gu) || [texto];
    texto = frases.slice(0, AJUSTES.frasesInternet).join('').trim();
  }
  return { respuesta: texto, fuente: j.AbstractURL || 'https://duckduckgo.com/?q=' + encodeURIComponent(escrito) };
}

async function proxy(url, binario) {
  const r = await fetch('/proxy?url=' + encodeURIComponent(url), { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('sin respuesta (' + r.status + ')');
  return binario ? r.arrayBuffer() : r.text();
}

async function resultadosWeb(consulta) {
  const html = await proxy('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(consulta));
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return [...doc.querySelectorAll('a.result__a')].map(a => {
    const href = a.getAttribute('href') || '';
    const m = href.match(/[?&]uddg=([^&]+)/);
    try { return m ? decodeURIComponent(m[1]) : null; } catch { return null; }
  }).filter(Boolean);
}

function palabraPlausible(p) {
  return p.length >= 3 && p.length <= 18
    && /^[a-zA-Záéíóúñüäëïöü]+$/.test(p)
    && /[aeiouyáéíóúäëïöü]/i.test(p)
    && !/[^aeiouyáéíóúäëïöü]{4,}/i.test(p);
}

function legible(texto) {
  const letras = texto.match(/\p{L}/gu) || [];
  if (letras.length < 40) return false;
  const latinas = texto.match(/[a-zA-ZáéíóúñÁÉÍÓÚÑüÜ]/g) || [];
  if (latinas.length / letras.length <= 0.8) return false;
  const palabras = texto.split(/[^\p{L}]+/u).filter(Boolean);
  if (palabras.length < 4) return false;
  const buenas = palabras.filter(palabraPlausible).length;
  if (buenas / palabras.length < 0.5) return false;
  const cuenta = new Map();
  for (const p of palabras) { const k = p.toLowerCase(); cuenta.set(k, (cuenta.get(k) || 0) + 1); }
  const masRepetida = Math.max(...cuenta.values());
  return masRepetida / palabras.length < 0.3;
}

async function resumenPdfWeb(escrito) {
  let urls;
  try { urls = await resultadosWeb(`${escrito} filetype:pdf`); } catch { return null; }
  for (const url of urls.slice(0, 5)) {
    if (!/\.pdf(?:$|[?#])/i.test(url)) continue;
    try {
      const bytes = new Uint8Array(await proxy(url, true));
      const pdf = await textoDePdf(bytes);
      if (!pdf.texto || pdf.texto.length < 80 || esPdfCrudo(pdf.texto) || !legible(pdf.texto) || !pdf.texto.toLowerCase().includes(escrito.toLowerCase())) continue;
      return { respuesta: pdf.texto.trim(), fuente: url, esPdf: true, paginas: pdf.paginas };
    } catch {}
  }
  return null;
}

async function resumenPaginaWeb(escrito) {
  let urls;
  try { urls = await resultadosWeb(escrito); } catch { return null; }
  for (const url of urls.slice(0, 5)) {
    if (/\.(?:pdf|zip|jpg|jpeg|png|gif|mp4|mp3)(?:$|[?#])/i.test(url)) continue;
    if (/\b(?:wikipedia|wiktionary)\.org$/i.test(new URL(url).hostname)) continue;
    try {
      const html = await proxy(url);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('script,style,nav,header,footer').forEach(e => e.remove());
      const texto = (doc.body?.innerText || '').replace(/\n{2,}/g, '\n').replace(/[ \t]+/g, ' ').trim();
      if (texto.length < 200 || !texto.toLowerCase().includes(escrito.toLowerCase())) continue;
      const tope = Math.max(1, Math.min(3, AJUSTES.frasesInternet || 3));
      const frases = texto.match(/[^.]+(?:\.(?!\s+\p{Lu})[^.]*)*\.?/gu) || [texto];
      return { respuesta: frases.slice(0, tope).join('').trim().slice(0, 900), fuente: url };
    } catch {}
  }
  return null;
}

const NO_CLAVE = /^(?:por|que|quien|quienes|cual|cuales|donde|cuando|como|cuanto|cuanta|cuantos|cuantas|tiene|tienen|hay|es|son|fue|era|esta|estan|puede|pueden|hace|hacen|sirve|significa)$/;
async function resumenWikipedia(consulta, buscarParrafo, pideNumero = false) {
  const limpio = limpiar(consulta);
  const importantes = limpio.split(' ')
    .filter(p => p.length > 2 && !VACIAS.has(p) && !NO_CLAVE.test(p))
    .map(singular);
  if (!importantes.length) return null;
  const resultados = (await pedirWiki('es.wikipedia.org', { list: 'search', srsearch: consulta, srlimit: '6', srprop: '' })).search || [];
  pideNumero = pideNumero || /\bcuant[oa]s?\b/.test(limpio);
  for (const r of resultados) {
    const titulo = limpiar(r.title);
    if (r.title.split(' ').length > 4) continue;
    if (!importantes.some(p => titulo.includes(p))) continue;
    const pagina = ((await pedirWiki('es.wikipedia.org', {
      prop: 'extracts', explaintext: '1', redirects: '1', titles: r.title,
      ...(buscarParrafo ? {} : { exintro: '1' })
    })).pages || [])[0];
    const texto = (pagina && pagina.extract || '').replace(/​/g, '').trim();
    if (texto.length < 40 || /(?:puede |hace referencia a |)(?:varios|distintos|diferentes) (?:art[íi]culos|significados|cosas)|puede referirse|desambiguaci/i.test(texto.slice(0, 250))) continue;
    let parrafo = texto;
    if (buscarParrafo) {
      const parrafos = texto.split(/\n+/).filter(l => l.length > 60 && !/^==/.test(l));
      const puntuar = p => importantes.filter(w => limpiar(p).includes(w)).length + (pideNumero && /\d/.test(p) ? 1 : 0);
      const mejor = parrafos.map(p => ({ p, n: puntuar(p) })).sort((a, b) => b.n - a.n)[0];
      const minimo = pideNumero ? 1 : Math.min(2, importantes.length);
      parrafo = mejor && mejor.n >= minimo
        ? mejor.p
        : (texto.split(/\n+/).find(l => l.length > 80) || texto);
    }
    const frases = parrafo.replace(/\s+/g, ' ').match(/[^.]+(?:\.(?!\s+\p{Lu})[^.]*)*\.?/gu) || [parrafo];
    const tope = Math.max(1, Math.min(3, AJUSTES.frasesInternet || 3));
    const respuesta = frases.slice(0, tope).join('').trim().slice(0, 900);
    if (pideNumero && !/\d/.test(respuesta)) continue;
    return {
      respuesta,
      fuente: 'https://es.wikipedia.org/wiki/' + encodeURIComponent(pagina.title.replace(/ /g, '_'))
    };
  }
  return null;
}

function leerSentidos(texto) {
  const desde = texto.indexOf('== Español ==');
  if (desde < 0) return [];
  const espanol = texto.slice(desde + 13).split(/\n== [^=]/)[0];
  const lineas = espanol.split('\n').map(l => l.trim());
  const sentidos = [];
  for (let i = 0; i < lineas.length && sentidos.length < sinTope(AJUSTES.sentidos); i++) {
    const m = lineas[i].match(/^\d{1,2}(?: (.*))?$/);
    if (!m) continue;
    const significado = lineas[i + 1] || '';
    if (significado.length < 8) continue;
    let ejemplo = '';
    for (let j = i + 2; j < lineas.length && !/^(\d{1,2}( |$)|=)/.test(lineas[j]); j++) {
      const e = lineas[j].match(/^Ejemplos?: (.{8,})$/);
      if (e) { ejemplo = e[1]; break; }
    }
    sentidos.push({ area: m[1] || '', significado, ejemplo });
  }
  return sentidos;
}

async function consultarInternet(tema, escrito, porPalabra) {
  const enciclopedia = async () => {
    const p = await paginaWiki('es.wikipedia.org', tema, escrito, { exintro: '1' });
    if (!p || /(?:puede |hace referencia a |)(?:varios|distintos|diferentes) (?:art[íi]culos|significados|cosas)|puede referirse|desambiguaci/i.test(p.texto.slice(0, 300))) return null;
    const parrafo = p.texto.replace(/​/g, '').split('\n').find(l => l.length > 40);
    if (!parrafo) return null;
    if (!(AJUSTES.frasesInternet > 0)) return { respuesta: p.texto.replace(/​/g, '').trim(), fuente: 'https://es.wikipedia.org/wiki/' + encodeURIComponent(p.titulo.replace(/ /g, '_')) };
    const frases = parrafo.match(/[^.]+(\.(?!\s+\p{Lu})[^.]*)*\.?/gu) || [parrafo];
    return {
      respuesta: frases.slice(0, AJUSTES.frasesInternet).join('').trim(),
      fuente: 'https://es.wikipedia.org/wiki/' + encodeURIComponent(p.titulo.replace(/ /g, '_'))
    };
  };
  const diccionario = async () => {
    const p = await paginaWiki('es.wiktionary.org', tema, escrito, {});
    const sentidos = p ? leerSentidos(p.texto) : [];
    if (!sentidos.length) return null;
    const lista = sentidos.map((s, i) => `${i + 1}. ${s.area ? '(' + s.area + ') ' : ''}${s.significado}` + (s.ejemplo ? ` Ejemplo: ${s.ejemplo}` : ''));
    return {
      respuesta: (sentidos.length > 1 ? `"${p.titulo}" tiene varios sentidos:\n` : `"${p.titulo}":\n`) + lista.join('\n'),
      fuente: 'https://es.wiktionary.org/wiki/' + encodeURIComponent(p.titulo.replace(/ /g, '_'))
    };
  };
  const resumen = async () => {
    const d = await resumenDuckDuckGo(escrito);
    return d && { respuesta: d.respuesta, fuente: d.fuente };
  };
  const rapidas = porPalabra ? [diccionario, enciclopedia, resumen] : [enciclopedia, resumen, diccionario];
  const tope = sinTope(AJUSTES.fuentesInternet);
  const vistos = new Set();
  const normales = [];
  for (const intento of rapidas) {
    if (normales.length >= tope) break;
    let hallado;
    try { hallado = await intento(); } catch { continue; }
    if (!hallado) continue;
    let host; try { host = new URL(hallado.fuente).hostname; } catch { host = hallado.fuente; }
    if (vistos.has(host)) continue;
    vistos.add(host);
    normales.push({ ...hallado, host });
  }
  if (normales.length) {
    const [primero, ...resto] = normales;
    if (!resto.length) return primero;
    const extra = resto.map(h => `\n\nTambién en ${h.host}: ${h.respuesta}`).join('');
    return { respuesta: primero.respuesta + extra, fuente: primero.fuente };
  }
  for (const intento of [() => resumenPdfWeb(escrito), () => resumenPaginaWeb(escrito)]) {
    try {
      const hallado = await intento();
      if (hallado) return hallado;
    } catch {}
  }
  return null;
}

const CODIGO = {
  php: /<\?php\b[\s\S]{20,900}?\?>/g,
  html: /<(html|table|form|ul)\b[\s\S]{20,700}?<\/\1>/gi,
  nmap: /^(?:[$#] ?)?nmap -[^\n]{3,90}$/gm
};

function codigoSano(codigo) {
  if (!codigo) return false;
  if (/[�]|Ã|Â/.test(codigo)) return false;
  if (/\bmysql_(connect|pconnect|query|select_db|fetch|fetch_array|fetch_assoc|close|real_escape|escape_string|num_rows|result|error|insert_id)\s*\(/i.test(codigo)) return false;
  if (/\bereg(_replace)?\s*\(|\bsplit\s*\(|\bset_magic_quotes|magic_quotes_gpc/i.test(codigo)) return false;
  return true;
}

function ejemplosDeCodigo(libros, tema) {
  if (!CODIGO[tema]) return [];
  const vistos = new Map();
  for (const { nombre, texto } of libros) {
    if (/^(carpeta|internet) /.test(nombre)) continue;
    const dudoso = /^imagen |SESSloN|\(xx|=xx/.test(nombre + texto);
    for (const [trozo] of texto.replace(/\r/g, '').matchAll(CODIGO[tema])) {
      const codigo = trozo.replace(/\n{2,}/g, '\n').trim();
      const cuenta = c => codigo.split(c).length - 1;
      if (/www\.|DESDE CERO|<<<|xx|''|[Ñ¿]|\.\.\./.test(codigo) || cuenta('{') !== cuenta('}') || cuenta('<?php') > 1 || cuenta('"') % 2
        || /[(\[=]\s*x[\p{L}<']|II|lI|loN|\(_/u.test(codigo)) continue;
      if (!codigoSano(codigo)) continue;
      if (!vistos.has(codigo)) vistos.set(codigo, { doc: nombre.replace(/\.txt$/, ''), dudoso, curado: /^curso /i.test(nombre) });
    }
  }
  return [...vistos].map(([codigo, de]) => ({ codigo, ...de }));
}
