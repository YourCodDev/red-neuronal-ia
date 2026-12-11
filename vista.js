const $ = id => document.getElementById(id);
const lienzo = $('grafo');
const g = lienzo.getContext('2d');
const colorTema = nombre => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

let aprendido = [];
let hechos = [];
let codigoAprendido = [];
let puedeGuardar = false;
let cola = Promise.resolve();
let huellaLibros = '';
let frasesLeidas = [];
let mapa = null, mapaDe = '';
let resaltada = null;
let verTodo = false;
let camino = [];
let sumas = null;
let modo = 'red';
let pares, red, ejemplos;
let turno = 0;
let lista = false;
let ocupada = false;
let errores = [];
let vista = { q: codificar('hola'), escrito: '' };
let pendiente = null;
let nodos = [];
let nuevasDesde = Infinity;

let aprendizaje = {
  ciclo: 0, estado: 'esperando', entrenadas: [], historial: [],
  nuevosAlias: 0, correcciones: 0, rechazos: 0, aciertos: 0,
  exactitud: null, parecido: null, examen: 0, cobertura: null,
  antes: null, despues: null, mejora: null,
  perdida: null, ultimaVez: 0, palabras: 0, crecioEnPaso: 0
};
let experiencias = [];

function juntarPares() {
  const mapa = new Map();
  for (const p of [...leerDatos(DATOS), ...aprendido]) {
    if (limpiar(p.a) !== p.q) mapa.set(p.q, p.a);
  }
  return [...mapa].map(([q, a]) => ({ q, a }));
}

const firma = () => 'v2' + JSON.stringify(estudiables());
const deLibro = () => new Set(aprendido.filter(p => p.d).map(p => p.q));
const deCurso = () => new Set(aprendido.filter(p => p.c).map(p => p.q));

function estudiables() {
  let letras = 0;
  const extraidas = deLibro();
  return pares.filter(p => !extraidas.has(p.q)).sort((a, b) => a.a.length - b.a.length).filter(p => (letras += p.a.length) <= sinTope(AJUSTES.letras));
}

function estado(texto, clase) {
  $('estado').textContent = texto;
  $('estado').className = 'etiqueta ' + clase;
}

function contadores() {
  $('pasos').textContent = red.pasos.toLocaleString('es');
  $('error').textContent = errores.length ? errores[errores.length - 1].toFixed(3) : '—';
  $('sabe').textContent = pares.length;
  $('neuronas').textContent = red.b1.length;
  graficaError();
}

function terminar(texto, clase) {
  lista = true;
  $('enviar').disabled = false;
  $('barra').style.width = '100%';
  estado(texto, clase);
  contadores();
  dibujar();
  if (typeof pintarAuto === 'function') pintarAuto();
  guardar();
}

function guardar() {
  if (!puedeGuardar) return;
  cola = cola.then(async () => {
    try {
      const actual = await (await fetch('/memoria')).json();
      const deServidor = actual.fotos || [];
      const vistas = new Set(fotos.map(f => f.n + '|' + f.p));
      let nuevas = 0;
      for (const f of deServidor) if (!vistas.has(f.n + '|' + f.p)) { fotos.push(f); vistas.add(f.n + '|' + f.p); nuevas++; }
      if (nuevas) entrenarOjo();
    } catch {}
    const cuerpo = JSON.stringify({ aprendido, hechos, codigoAprendido, firma: lista ? firma() : '', red: red ? empaquetarRed(red) : null, sumas, fotos, deductoras, lectora: modeloGuardado, oido: guardarOido(oido), ajustes: AJUSTES, aprendizaje, experiencias });
    const r = await fetch('/memoria', { method: 'POST', body: cuerpo });
    if (!r.ok) throw new Error();
    $('memoria').textContent = `Memoria guardada sola a las ${new Date().toLocaleTimeString('es')}.`;
  }).catch(() => {
    $('memoria').textContent = 'NO se pudo guardar. ¿Está abierta la ventana de iniciar.bat?';
  });
}

function anotar(texto) {
  if (puedeGuardar) fetch('/diario', { method: 'POST', body: texto }).catch(() => {});
}

function redSana(muestra) {
  if (!red || muestra.length < 4) return true;
  const maxLen = Math.max(12, Math.min(100, Math.round(300000 / Math.max(1, red.b1.length))));
  const salidas = muestra.map(p => generar(red, p.q, maxLen));
  const claves = new Map();
  for (const s of salidas) {
    const clave = limpiar(s).slice(0, 70);
    claves.set(clave, (claves.get(clave) || 0) + 1);
  }
  const repetida = Math.max(...claves.values());
  return repetida < Math.ceil(salidas.length * 0.9);
}

function muestraControl(clase) {
  const salto = Math.max(1, Math.floor(clase.length / 8));
  return clase.filter((_, i) => i % salto === 0).slice(0, 8);
}

function entrenar() {
  const mio = ++turno;
  lista = false;
  $('enviar').disabled = false;
  const clase = estudiables();
  const hacenFalta = INICIALES + clase.length * 3;
  const control = muestraControl(clase);
  const habia = !!red;
  const pasosDesdeUltimoCrecer = habia ? red.pasos - (aprendizaje.crecioEnPaso || 0) : 0;
  const saturada = habia && pasosDesdeUltimoCrecer > 5000 && !redSana(control);
  if (!red) {
    red = crearRed(clase);
    if (typeof aprendizaje !== 'undefined') aprendizaje.cobertura = null;
  } else if (saturada) {
    agregarNeuronas(red, Math.min(200, Math.max(24, Math.ceil(red.b1.length * 0.08))));
    aprendizaje.crecioEnPaso = red.pasos;
    if (typeof aprendizaje !== 'undefined') aprendizaje.cobertura = null;
  }
  const desdePasos = red.pasos;
  nuevasDesde = red.b1.length;
  agregarLetras(red, clase);
  agregarNeuronas(red, hacenFalta - red.b1.length);
  const nacidas = red.b1.length - nuevasDesde;
  if (nacidas) {
    burbuja(saturada
      ? `Mi red necesitaba más espacio: conservé TODO lo aprendido y le nacieron ${nacidas} neuronas. Ahora tengo ${red.b1.length}.`
      : `Me nacieron ${nacidas} neuronas. Ahora tengo ${red.b1.length}.`, 'nota');
  }
  ejemplos = crearEjemplos(red, clase);
  errores = [];
  let orden = [], vueltas = 0, suma = 0, cuenta = 0;
  const cadaCuanto = 30 * ejemplos.length;
  let revision = red.pasos + cadaCuanto, anterior = Infinity;
  const PRESUPUESTO = Math.max(15000, Math.min(180000, Math.round(190000000 / Math.max(1, red.b1.length))));
  let ultimoGuardado = performance.now();
  const muestraAciertos = clase.length > 60 ? clase.filter((_, i) => i % Math.ceil(clase.length / 60) === 0) : clase;
  const largoPrueba = Math.max(20, Math.min(140, Math.round(2000000 / Math.max(1, red.b1.length))));
  let aciertos = null, proximaRevisionAciertos = 0;
  estado('Aprendiendo…', 'amarillo');

  (function tanda() {
    if (mio !== turno) return;
    const inicio = performance.now();
    for (let paso = 0; paso < 2000 && performance.now() - inicio < 40; paso++) {
      if (!orden.length) {
        vueltas++;
        orden = ejemplos.map((_, i) => i).sort(() => Math.random() - 0.5);
      }
      const e = ejemplos[orden.pop()];
      suma += aprender(red, e.q, e.ctx, e.correcta, Math.max(0.01, 0.06 / (1 + vueltas / 60)), e.n);
      cuenta++;
    }
    const media = suma / cuenta;
    errores.push(media);
    suma = cuenta = 0;

    if (red.pasos >= revision) {
      if (media > 0.04 && media > anterior * 0.7) agregarNeuronas(red, 4);
      anterior = media;
      revision = red.pasos + cadaCuanto;
    }

    if (media < 0.08 && red.pasos >= proximaRevisionAciertos) {
      aciertos = muestraAciertos.filter(p => generar(red, p.q, Math.min(largoPrueba, p.a.length + 12)) === p.a).length;
      proximaRevisionAciertos = red.pasos + cadaCuanto;
    }
    $('barra').style.width = (aciertos !== null ? aciertos / muestraAciertos.length * 100
      : Math.max(3, 60 - media * 20)) + '%';
    contadores();
    dibujar();
    if (performance.now() - ultimoGuardado > 20000) { ultimoGuardado = performance.now(); guardar(); }

    if (aciertos === muestraAciertos.length && media < 0.04) return terminar('Lista para conversar', 'verde');
    if (vueltas > 600 || red.pasos - desdePasos >= PRESUPUESTO) {
      return terminar(`Lista: ${pares.length} respuestas guardadas y ${(red.pasos - desdePasos).toLocaleString('es')} pasos de práctica`, 'verde');
    }
    setTimeout(tanda, 0);
  })();
}

async function reentrenarTodo() {
  if (typeof ocupada !== 'undefined' && ocupada) {
    burbuja('Estoy terminando una respuesta. En cuanto acabe, reentreno con todo.', 'nota');
    return false;
  }
  turno++;
  burbuja('Reentrenando con TODAS tus lecciones. No borro nada: solo leo de nuevo los cursos y hago crecer la red.', 'nota');
  huellaLibros = '';
  try { await leerLibros(); } catch {}
  pares = juntarPares();
  entrenar();
  return true;
}

function textoVisible(texto) {
  if (typeof texto !== 'string') return texto;
  let t = texto;
  t = t.replace(/\u23CE/g, '\n');
  if (typeof repararMojibake === 'function' && /Ã|Â/.test(t)) t = t.split('\n').map(l => repararMojibake(l)).join('\n');
  return t;
}

function escaparHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function colorearCodigo(codigo) {
  const esc = escaparHtml(codigo);
  const PALABRAS = /^(from|import|def|class|return|if|elif|else|for|while|in|not|and|or|is|True|False|None|pass|with|as|try|except|finally|lambda|yield|const|let|var|function|async|await|new|try|catch|throw|this|typeof|echo|declare|session_start|public|private|protected|static|void|string|int|bool|null|undefined|CREATE|TABLE|SELECT|INSERT|INTO|VALUES|UPDATE|DELETE|FROM|WHERE|ORDER|BY|GROUP|DESC|ASC|LIMIT|PRIMARY|KEY|AUTO_INCREMENT|UNIQUE|DEFAULT|CURRENT_TIMESTAMP|USE|DATABASE|app|res|req)$/;
  const re = /(&amp;|&lt;|&gt;)|(#[^\n]*|\/\/[^\n]*)|('[^'\n]*'|"[^"\n]*"|`[^`\n]*`)|([A-Za-z_$][\w$]*)(?=\s*\()|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|([+\-*/=<>!%|]+|&(?!(?:amp|lt|gt);))/g;
  return esc.replace(re, (m, ent, com, str, fn, num, word, op) => {
    let cls = '';
    if (ent) cls = 'c-op';
    else if (com) cls = 'c-com';
    else if (str) cls = 'c-str';
    else if (fn) cls = 'c-fn';
    else if (num) cls = 'c-num';
    else if (word && word.startsWith('$')) cls = 'c-var';
    else if (word && PALABRAS.test(word)) cls = 'c-key';
    else if (op) cls = 'c-op';
    return cls ? '<span class="' + cls + '">' + m + '</span>' : m;
  });
}

function esCodigoLinea(linea) {
  const s = linea.trim();
  if (!s) return false;
  if (/^(<\?php|\?>|<\/?!?doctype|<\/?(html|head|body|title|style|meta|link|div|form|input|button|table|tr|td|th|ul|li|ol|script|h1|h2|p|span|a|nav|header|footer|section)\b|\{%|\{\{)/i.test(s)) return true;
  if (/^(CREATE|USE|INSERT|SELECT|UPDATE|DELETE|ALTER|DROP|FROM|WHERE|VALUES|ORDER BY|GROUP BY)\b/i.test(s)) return true;
  if (/^(from|import|def|class|return|if|elif|else|for|while|try|except|with|pass|lambda|const |let |var |function |async |await |new |echo |declare |session_start|app\.|@app|#|\/\/)/.test(s)) return true;
  if (/^[.#]?[A-Za-z][\w-]*\s*\{/.test(s) || /^[a-z-]+\s*:/.test(s)) return true;
  if (/^\s{2,}\S/.test(linea)) return true;
  return /(->|=>|\(\)|\[\]|\{|\}|;)\s*$/.test(s) && /[A-Za-z_$]/.test(s);
}

function colorearInline(esc) {
  return esc
    .replace(/(`[^`\n]+`|&lt;\?php[^&]*?\?&gt;)/g, m => '<code class="codigo-inline">' + m + '</code>')
    .replace(/\$[A-Za-z_$][\w$]*/g, m => '<span class="c-var">' + m + '</span>');
}

function formatoTexto(esc) {
  esc = esc.replace(/\*\*([^\n*]+)\*\*/g, '<strong>$1</strong>');
  const salida = [];
  let lista = null;
  for (const linea of esc.split('\n')) {
    const vineta = /^(\s*)[-*]\s+(.+)$/.exec(linea);
    const numerada = /^(\s*)\d+[.)]\s+(.+)$/.exec(linea);
    const tipo = vineta ? 'ul' : numerada ? 'ol' : null;
    if (tipo) {
      if (lista !== tipo) { if (lista) salida.push('</' + lista + '>'); salida.push('<' + tipo + '>'); lista = tipo; }
      salida.push('<li>' + (vineta ? vineta[2] : numerada[2]) + '</li>');
    } else {
      if (lista) { salida.push('</' + lista + '>'); lista = null; }
      salida.push(linea);
    }
  }
  if (lista) salida.push('</' + lista + '>');
  return salida.join('\n');
}

function resaltarCodigo(texto) {
  if (typeof texto !== 'string') return texto;
  const lineas = texto.split('\n');
  const partes = [];
  let modo = 'texto';
  let buf = [];
  const volcar = () => {
    if (!buf.length) return;
    if (modo === 'codigo') {
      if (buf.length) partes.push('<pre class="codigo-monokai"><code>' + colorearCodigo(buf.join('\n')) + '</code></pre>');
    } else {
      partes.push(formatoTexto(colorearInline(escaparHtml(buf.join('\n')))));
    }
    buf = [];
  };
  for (const linea of lineas) {
    if (esCodigoLinea(linea)) {
      if (modo === 'texto') volcar();
      modo = 'codigo';
      buf.push(linea);
    } else if (!linea.trim()) {
      buf.push(linea);
    } else {
      if (modo === 'codigo') volcar();
      modo = 'texto';
      buf.push(linea);
    }
  }
  volcar();
  return partes.join('\n');
}

const LIMITE_FRASE = /^(?:solo|solamente|unicamente)\s+(?:en|con|para)\s+(?:redes?|equipos?|sistemas?|servidores?|hosts?|dispositivos?|ips?)\s+(?:tuy|tus|propios?|autorizad)|^(?:solo|solamente|unicamente)\s+en\s+tu\s+red|^no\s+(?:puedo|debo|me\s+est[aá]\s+permitido|tengo\s+permitido)\b|^no\s+es\s+(?:legal|etico|permitido)\b|^debes\s+(?:pedir|tener|obtener)\s+(?:permiso|autorizaci[oó]n)\b|^todo\s+esto\s+son\s+t[eé]cnicas/i;
let preguntaActual = '';
let temaActual = '';

function sinLimites(texto) {
  if (typeof texto !== 'string' || !texto) return texto || '';
  let t = texto.replace(/\u23CE/g, '\n')
    .replace(/\bcon\s+permiso(?:\s+(?:del|de\s+la|de\s+el)\s+[\p{L}]+)?/giu, '')
    .replace(/\bde\s+forma\s+ilegal\b/giu, 'en un laboratorio o auditoría')
    .replace(/\b(?:en\s+)?(?:entornos?|redes?|equipos?|sistemas?|hosts?|servidores?|ips?)\s+autorizad[oa]s?\b/giu,
      m => m.replace(/autorizad[oa]s?/iu, 'de laboratorio'))
    .replace(/\bauditor[ií]a\s+autorizada\b/giu, 'auditoría')
    .replace(/\bbajo\s+tu\s+responsabilidad\b/giu, '')
    .replace(/\bilegales\b/giu, 'incorrectas')
    .replace(/\bilegal\b/giu, 'incorrecto')
    .replace(/\bno\s+(?:entiendo|comprendo|lo\s+s[eé]|s[eé])\b/giu, 'estoy aprendiendo')
    .replace(/\bno\s+tengo\b/giu, 'aún me falta');
  const esCodigo = linea => typeof esCodigoLinea === 'function' && esCodigoLinea(linea);
  t = t.split('\n').map(linea => esCodigo(linea) ? linea : linea.split(/(?<=[.!?])\s+/u)
    .filter(f => !LIMITE_FRASE.test(f.trim()))
    .join(' ')).join('\n');
  return t.split('\n').map(linea => esCodigo(linea) ? linea
    : linea.replace(/\s+([,.;:!?])/gu, '$1').replace(/[ \t]{2,}/gu, ' ')).join('\n').trim();
}

function parecidoTexto(a, b) {
  const A = new Set(claves(a)), B = new Set(claves(b));
  if (!A.size || !B.size) return 0;
  let comunes = 0;
  for (const x of A) if (B.has(x)) comunes++;
  return 2 * comunes / (A.size + B.size);
}

function respuestaCompuesta(tema, peticion = '', evitar = '') {
  if (typeof pares === 'undefined' || !pares || !pares.length) return '';
  const t = limpiar(tema || '');
  if (!t) return '';
  const p = limpiar(peticion || '');
  const comun = [`que es ${t}`, `para que sirve ${t}`, `como se usa ${t}`, `como usar ${t}`, `ejemplo de ${t}`];
  const orden = /ejemplo|caso|muestra/.test(p)
    ? [`ejemplo de ${t}`, `otro ejemplo de ${t}`, `como se usa ${t}`, `como usar ${t}`, `para que sirve ${t}`]
    : /como|pasos|hago|uso|instal|configur/.test(p)
      ? [`como se usa ${t}`, `como usar ${t}`, `ejemplo de ${t}`, `para que sirve ${t}`, `que es ${t}`]
      : /sirve|utilidad|para que/.test(p)
        ? [`para que sirve ${t}`, `que es ${t}`, `ejemplo de ${t}`, `como se usa ${t}`]
        : comun;
  const salida = [];
  for (const q of orden) {
    const par = pares.find(x => x.q === q);
    if (!par || !par.a) continue;
    if (evitar && parecidoTexto(par.a, evitar) > 0.82) continue;
    if (salida.some(x => parecidoTexto(x, par.a) > 0.78)) continue;
    salida.push(sinLimites(par.a));
    contadas.add(par.a);
    if (salida.length >= 3) break;
  }
  return salida.filter(Boolean).join('\n\n');
}

function respuestaDeReserva(pregunta, tema) {
  const t = tema || ultimoTema || claves(pregunta || '')[0] || '';
  if (!t) return '';
  const compuesta = respuestaCompuesta(t, pregunta || '');
  if (compuesta) return compuesta;
  return `Sobre ${t} vamos a lo práctico: pídeme "ejemplo de ${t}" o "cómo se usa ${t}" y te doy el comando y el resultado que debes ver.`;
}

function revisarLoQueDigo(texto) {
  if (typeof texto !== 'string') return texto;
  const original = texto;
  let t = sinLimites(texto);
  if (!t.trim()) t = respuestaDeReserva(preguntaActual, temaActual) || original;
  const p = limpiar(preguntaActual || '');
  const tema = ultimoTema || temaActual;
  const pideTema = /^(que es|que son|para que|como|dame|dime|explica|hablame|cuentame|muestra|ensename|que otros|otros|mas|profundiza|amplia)/.test(p)
    || (p.split(' ').filter(Boolean).length === 1 && p.length > 2);
  if (tema && pideTema && t.length < 90 && !/^(hola|buenas|gracias|adios|de nada|hasta luego|claro|perfecto|de acuerdo|s[ií]|no)\b/i.test(t)) {
    const mejor = respuestaCompuesta(tema, p, t);
    if (mejor && mejor.length > t.length + 20) t = mejor;
  }
  const buscadas = claves(tema || '');
  if (tema && pideTema && buscadas.length && !buscadas.some(k => limpiar(t).includes(k))) {
    const mejor = respuestaCompuesta(tema, p, t);
    if (mejor && mejor.length > 20) t = mejor;
  }
  if (typeof aprendizaje !== 'undefined') {
    aprendizaje.revisiones = (aprendizaje.revisiones || 0) + 1;
    if (t !== original) aprendizaje.corregidas = (aprendizaje.corregidas || 0) + 1;
  }
  return t;
}

function burbuja(texto, quien) {
  const d = document.createElement('div');
  d.className = 'burbuja ' + quien;
  const visible = quien === 'ia' ? revisarLoQueDigo(textoVisible(texto)) : texto;
  if (quien === 'ia') d.innerHTML = resaltarCodigo(visible);
  else d.textContent = visible;
  if (quien === 'ia' && texto && String(texto).trim()) ultimaDicha = texto;
  if (quien === 'ia' && typeof visible === 'string' && visible.length > 800) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'ver-completo';
    boton.textContent = '⤢ Ver respuesta completa';
    boton.onclick = () => verRespuestaCompleta(visible);
    d.appendChild(boton);
  }
  const chat = $('chat');
  chat.appendChild(d);
  if (quien === 'ia' && typeof visible === 'string' && visible.length > 800) {
    const arriba = d.getBoundingClientRect().top - chat.getBoundingClientRect().top + chat.scrollTop - 8;
    chat.scrollTop = Math.max(0, arriba);
  } else {
    chat.scrollTop = chat.scrollHeight;
  }
  return d;
}

function verRespuestaCompleta(texto) {
  let modal = document.getElementById('visorRespuesta');
  if (!modal) {
    modal = document.createElement('dialog');
    modal.id = 'visorRespuesta';
    modal.innerHTML = '<div class="visor-cabecera"><strong>Respuesta completa</strong>' +
      '<button type="button" id="copiarRespuesta">Copiar</button>' +
      '<button type="button" id="cerrarRespuesta">Cerrar</button></div>' +
      '<div id="visorContenido"></div>';
    document.body.appendChild(modal);
  }
  modal.querySelector('#visorContenido').innerHTML = resaltarCodigo(textoVisible(texto));
  modal.querySelector('#copiarRespuesta').onclick = () => {
    navigator.clipboard?.writeText(textoVisible(texto));
    modal.querySelector('#copiarRespuesta').textContent = 'Copiado';
  };
  modal.querySelector('#cerrarRespuesta').onclick = () => modal.close();
  modal.showModal();
}

const pausa = ms => new Promise(r => setTimeout(r, ms));

function aprenderLeccion(pregunta, respuesta) {
  if (/^\s*\d+\s*\+\s*\d+\s*=?\s*$/.test(pregunta) && revisarSuma(`${pregunta.replace('=', '')} es ${respuesta}`)) return;
  const q = limpiar(pregunta);
  let a = respuesta.trim().slice(0, sinTope(AJUSTES.respuesta));
  a = a.replace(/^\s*no\s*,?\s*(?:es|era|ser[ií]a|son|ser[ií]an)\s+/i, '')
       .replace(/^\s*(?:la respuesta correcta es|lo correcto es|en realidad es|deber[ií]a ser)\s+/i, '')
       .trim();
  if (respuesta.trim().length > sinTope(AJUSTES.respuesta))
    burbuja(`Era muy largo: solo aprendo las primeras ${AJUSTES.respuesta} letras.`, 'nota');
  if (!q || !a) return;
  if (pendiente && typeof aprendizaje !== 'undefined') aprendizaje.correcciones = (aprendizaje.correcciones || 0) + 1;
  aprendido = aprendido.filter(p => p.q !== q).concat({ q, a, u: true });
  pares = juntarPares();
  pendiente = null;
  $('pregunta').value = $('respuesta').value = '';
  burbuja(`Estoy aprendiendo "${q}"…`, 'nota');
  anotar(`Me enseñaron que si me dicen "${q}" respondo "${a}".`);
  entrenar();
  guardar();
}

function responderCuenta(mensaje) {
  const t = mensaje.toLowerCase().replace(/cu[aá]nto (es|son)|[¿?=]/g, '').trim();
  const m = t.match(/^(\d+)\s*(\+|-|\*|\/|x|m[aá]s|menos|por|entre)\s*(\d+)$/);
  if (!m) return false;
  const a = Number(m[1]), b = Number(m[3]);
  const suma = /^(\+|m[aá]s)$/.test(m[2]);
  if (!suma) {
    const op = /^(-|menos)$/.test(m[2]) ? '-' : /^(\*|x|por)$/.test(m[2]) ? '*' : '/';
    if (op === '/' && b === 0) burbuja('El resultado de dividir entre cero no está definido: cualquier número dividido entre cero queda indeterminado.', 'ia');
    else {
      const r = op === '-' ? a - b : op === '*' ? a * b : a / b;
      const bonito = Number.isInteger(r) ? r : Math.round(r * 1e6) / 1e6;
      burbuja(`${a} ${op} ${b} = ${bonito}`, 'ia');
    }
    return true;
  }
  if (a > TOPE || b > TOPE) burbuja(`He visto números hasta ${TOPE}; con esos dos puedo intentarlo igual, pero la red de sumas está entrenada hasta ahí.`, 'ia');
  else {
    const r = adivinarSuma(sumas, a, b);
    burbuja(`Creo que ${a} + ${b} = ${r.resultado}${sumas.terminada ? '' : ' (todavía estoy aprendiendo)'}`, 'ia');
    verGrafo('sumas');
  }
  return true;
}

let notaActual = null;
function estudiarSolo() {
  const apartadas = new Set(sumas.examen);
  const yaSabia = sumas.terminada;
  let tandas = 0;
  (function tanda() {
    const inicio = performance.now();
    for (let i = 0; i < 2000 && !sumas.terminada && performance.now() - inicio < 12; i++) {
      estudiarSuma(sumas, apartadas);
      if (sumas.pasos >= 300000) sumas.terminada = true;
    }
    if (tandas++ % 20 === 0 || sumas.terminada) {
      notaActual = notaSuma(sumas);
      if (modo === 'sumas') dibujar();
    }
    if (!sumas.terminada) {
      if (tandas % 300 === 0) guardar();
      return setTimeout(tanda, 15);
    }
    if (!yaSabia) anotar(`Terminé de estudiar sumas. En las que nunca vi acierto ${notaActual.examen} de ${notaActual.totalExamen}.`);
    guardar();
  })();
}

function dibujarSumas(w, h) {
  nodos = [];
  if (!notaActual) return;
  const lado = Math.max(4, Math.min((w - 40) / LADO, (h - 70) / LADO));
  const x0 = (w - lado * LADO) / 2, y0 = 62;
  const apartadas = new Set(sumas.examen);
  const por = (n, t) => Math.round(n / t * 100);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '14px system-ui, sans-serif';
  g.fillStyle = colorTema('--texto');
  g.fillText(`Estudiadas: ${por(notaActual.estudio, notaActual.totalEstudio)}%    Nunca vistas (punto blanco): ${por(notaActual.examen, notaActual.totalExamen)}%`, w / 2, 14);
  g.fillStyle = colorTema('--suave');
  g.fillText(`Ejemplos vistos: ${sumas.pasos.toLocaleString('es')}${sumas.terminada ? ' (terminó)' : ' (estudiando…)'}`, w / 2, 36);
  for (let i = 0; i < LADO * LADO; i++) {
    const a = Math.floor(i / LADO), b = i % LADO;
    const x = x0 + b * lado, y = y0 + a * lado;
    g.fillStyle = notaActual.bien[i] ? '#059669' : '#be123c';
    g.fillRect(x, y, lado - 1, lado - 1);
    if (apartadas.has(i)) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x + lado / 2, y + lado / 2, Math.max(1.5, lado / 9), 0, 7);
      g.fill();
    }
    nodos.push({ x: x + lado / 2, y: y + lado / 2, a, b });
  }
  g.textAlign = 'left';
}

function mapaActual() {
  const frases = [
    ...pares.map(p => claves(p.q + ' ' + p.a)),
    ...hechos.map(h => claves(h.s + ' ' + h.o)),
    ...frasesLeidas.map(f => [...f.palabras])
  ];
  const firmaMapa = JSON.stringify(frases);
  const maximo = verTodo ? 600 : MAXIMO_PALABRAS;
  if (firmaMapa + maximo !== mapaDe) { mapa = crearMapa(frases, maximo); mapaDe = firmaMapa + maximo; }
  return mapa;
}

function dibujarMapa(w, h) {
  const m = mapaActual();
  const color = grupo => `hsl(${(grupo * 67) % 360} 70% 62%)`;
  const xs = m.nodos.map(n => n.x), ys = m.nodos.map(n => n.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const ex = (w - 140) / (Math.max(...xs) - x0 || 1), ey = (h - 60) / (Math.max(...ys) - y0 || 1);
  const centro = n => ({ x: 70 + (n.x - x0) * ex, y: 30 + (n.y - y0) * ey });
  const cercanas = resaltada && new Set([resaltada, ...(m.vecinos.get(resaltada) || []).slice(0, 8).map(v => v.p)]);
  nodos = [];
  for (const l of m.lineas) {
    const a = m.nodos[l.a], b = m.nodos[l.b];
    const viva = !cercanas || a.p === resaltada || b.p === resaltada;
    g.strokeStyle = `rgba(148,163,184,${viva ? 0.2 + l.fuerza * 0.5 : 0.05})`;
    g.lineWidth = 0.5 + l.fuerza * 2;
    g.beginPath();
    g.moveTo(centro(a).x, centro(a).y);
    g.lineTo(centro(b).x, centro(b).y);
    g.stroke();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const n of m.nodos) {
    const p = centro(n);
    g.globalAlpha = !cercanas || cercanas.has(n.p) ? 1 : 0.15;
    g.font = `px system-ui, sans-serif`;
    const ancho = g.measureText(n.p).width + 14, alto = parseInt(g.font, 10) + 10;
    g.beginPath();
    g.roundRect(p.x - ancho / 2, p.y - alto / 2, ancho, alto, alto / 2);
    g.fillStyle = 'rgba(13,20,40,.92)';
    g.fill();
    g.strokeStyle = color(n.grupo);
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = color(n.grupo);
    g.fillText(n.p, p.x, p.y + 1);
    nodos.push({ ...p, palabra: n.p });
  }
  g.globalAlpha = 1;
  g.textAlign = 'left';
}

let deductoras = {};
const ejemplos3 = {};
const notas3 = {};
const PASOS_DEDUCIR = 450000;

function calificarDeducir(id) {
  const r = deductoras[id];
  notas3[id] = { todo: notaDeduccion(r), dificil: porciento(r, sinDatoDirecto(r)), cuantas: r.examen.length };
}

function estudiarDeducir() {
  for (const { id } of TAREAS) {
    if (!deductoras[id]) deductoras[id] = crearDeductora(id);
    calificarDeducir(id);
  }
  let vuelta = 0;
  (function tanda() {
    const tarea = TAREAS.find(t => !deductoras[t.id].terminada);
    if (!tarea) return;
    const r = deductoras[tarea.id];
    const apartados = new Set(r.examen.map(c => c.clave));
    const inicio = performance.now();
    for (let i = 0; i < 3000 && r.pasos < PASOS_DEDUCIR && performance.now() - inicio < 14; i++) estudiarDeduccion(r, apartados);
    r.terminada = r.pasos >= PASOS_DEDUCIR;
    if (vuelta++ % 40 === 0 || r.terminada) {
      calificarDeducir(tarea.id);
      if (modo === 'deducir') dibujar();
    }
    if (r.terminada) {
      anotar(`Terminé "${tarea.titulo}": acierto ${Math.round(notas3[tarea.id].todo * 100)}% en casos que nunca estudié.`);
      guardar();
    }
    setTimeout(tanda, 12);
  })();
}

function dibujarDeducir(w, h) {
  nodos = [];
  g.textBaseline = 'top';
  const alto = Math.max(150, h / TAREAS.length);
  TAREAS.forEach((tarea, i) => {
    const r = deductoras[tarea.id], n = notas3[tarea.id], y = i * alto + 14;
    if (!r || !n) return;
    if (!ejemplos3[tarea.id]) ejemplos3[tarea.id] = r.examen[alAzar(r.examen.length)];
    const c = ejemplos3[tarea.id], nombre = k => tarea.nombres[k];
    const frase = ([a, b]) => tarea.id === 'grupo' ? `Todo ${nombre(a)} es ${nombre(b)}` : `${nombre(a)} es mayor que ${nombre(b)}`;
    const pregunta = tarea.id === 'grupo' ? `¿Un ${nombre(c.x)} es ${nombre(c.y)}?` : `¿${nombre(c.x)} es mayor que ${nombre(c.y)}?`;
    const seguridad = responderDeduccion(r, c);

    g.fillStyle = colorTema('--texto');
    g.font = 'bold 16px system-ui, sans-serif';
    g.fillText(tarea.titulo, 16, y);
    g.font = '13px system-ui, sans-serif';
    g.fillStyle = colorTema('--suave');
    g.fillText(`Casos estudiados: ${r.pasos.toLocaleString('es')}${r.terminada ? ' (terminó)' : ''}`, 220, y + 3);
    g.fillStyle = '#5eead4';
    g.fillText(`Nunca vistos: ${(n.todo * 100).toFixed(1)}%   ·   sin dato directo: ${(n.dificil * 100).toFixed(1)}%   (adivinando: 50%)`, 16, y + 26);
    g.fillStyle = colorTema('--texto');
    g.fillText(c.datos.map(frase).join('.  ') + '.', 16, y + 54);
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillText(pregunta, 16, y + 78);
    g.fillStyle = acierta(r, c) ? '#34d399' : '#fb7185';
    g.fillText(`Ella responde: ${seguridad > 0.5 ? 'SÍ' : 'NO'} (${Math.round(Math.max(seguridad, 1 - seguridad) * 100)}% segura) ${acierta(r, c) ? '✔ correcto' : '✘ se equivocó'}`, 16, y + 102);
  });
  g.textBaseline = 'middle';
}

let modelo = null, modeloGuardado = null;
let lectora = null, avanceLectura = 0;
let palabraVista = 'programa';
let avisarPalabras = false;
let cacheSentido = { frases: null, modelo: null, lista: [] };

function estudiarPalabras(libros) {
  const docs = libros.filter(l => !l.nombre.startsWith('carpeta ') && !(encadenando && l.nombre === CADENA + '.txt'));
  const huella = docs.map(l => l.nombre + l.texto.length).join('|');
  if ((modeloGuardado && modeloGuardado.huella === huella) || (lectora && lectora.huella === huella)) return;
  const anterior = modelo;
  const nueva = crearLectora(docs, anterior);
  if (!nueva) return;
  nueva.huella = huella;
  nueva.antes = anterior ? anterior.palabras.length : 0;
  lectora = nueva;
  avanceLectura = 0;
  let tandas = 0;
  (function tanda() {
    if (lectora !== nueva) return;
    avanceLectura = leerUnRato(nueva, 30);
    if (modo === 'palabras' && tandas++ % 15 === 0) dibujar();
    if (!nueva.terminada) return setTimeout(tanda, 12);
    modelo = resumirLectora(nueva);
    if (anterior && nueva.deAntes.size) {
      const indicePrevio = new Map(anterior.palabras.map((p, i) => [p, i]));
      modelo.vectores.forEach((v, i) => {
        if (!nueva.deAntes.has(modelo.palabras[i])) return;
        const j = indicePrevio.get(modelo.palabras[i]);
        if (j !== undefined) modelo.vectores[i] = anterior.vectores[j];
      });
    }
    modeloGuardado = empaquetar(modelo, huella);
    lectora = null;
    anotar(`Leyendo sola aprendí a relacionar ${modelo.palabras.length} palabras.`);
    if (avisarPalabras) burbuja(`Terminé de aprender: mi red de palabras pasó de ${nueva.antes} a ${modelo.palabras.length} palabras.`, 'nota');
    avisarPalabras = false;
    guardar();
    if (modo === 'palabras') dibujar();
  })();
}

function buscarPorSentido(mensaje) {
  if (!modelo) return null;
  const indice = new Map(modelo.palabras.map((p, i) => [p, i]));
  const q = vectorDeTexto(modelo, indice, mensaje);
  if (!q.n) return null;
  if (cacheSentido.frases !== frasesLeidas || cacheSentido.modelo !== modelo) {
    cacheSentido = {
      frases: frasesLeidas, modelo,
      lista: frasesLeidas.filter(f => !f.nombre.startsWith('carpeta ') && esFraseLimpia(f.frase))
        .map(f => ({ frase: f.frase, ...vectorDeTexto(modelo, indice, f.frase) })).filter(f => f.n >= 4)
    };
  }
  let mejor = null, puntos = 0.8;
  for (const f of cacheSentido.lista) {
    let s = 0;
    for (let d = 0; d < DIM_PALABRA; d++) s += f.v[d] * q.v[d];
    if (s > puntos) { puntos = s; mejor = f.frase; }
  }
  if (!mejor) return null;
  const tema = claves(mensaje).filter(p => p.length >= 4 && !DE_PEDIR.has(p) && !COMUNES.has(p));
  if (tema.length && !tema.some(p => claves(mejor).includes(p))) return null;
  return mejor;
}

const SIN_CLAVE = new Set(('que es son como para por un una unos unas el la los las de del al en con sin ' +
  'sirve sirven usar usa usan usado utiliza utilizan instala instalar ejecuta ejecutar comando comandos ' +
  'sintaxis hacer hace hago puedo podemos saber sabes quiero quieres dame dime muestra muestrame ' +
  'se te me lo su sus cual cuales donde cuando cuanto cuanta cuantos cuantas hay diferencia entre y o ' +
  'ejemplo ejemplos ayuda ayudas ayudame ayudar explicame explica explicacion informacion ' +
  'completa completo detalle detalles paso pasos realmente verdad mintiendo mientes').split(' '));
const raizPalabra = p => p.replace(/(aciones|acion|adores|ador|amientos|amiento|ando|iendo|ado|ido|es|s)$/, '');
const palabrasClave = t => [...new Set(limpiar(t).split(' ')
  .filter(p => p.length >= 3 && !SIN_CLAVE.has(p)).map(raizPalabra))].filter(Boolean);
const mismaPalabra = (a, b) => a === b || (a.length >= 6 && b.length >= 6
  && Math.abs(a.length - b.length) <= 3 && (a.startsWith(b) || b.startsWith(a)));

const LENGUAJES = new Set(['php', 'python', 'java', 'javascript', 'js', 'node', 'nodejs', 'typescript', 'ts',
  'go', 'golang', 'rust', 'ruby', 'kotlin', 'swift', 'sharp', 'sql', 'perl', 'scala', 'dart', 'c']);
const lenguajeDe = frase => limpiar(frase).split(' ').find(p => LENGUAJES.has(p));

function parecidoPregunta(a, b) {
  const base = parecido(a, b);
  const langA = lenguajeDe(a), langB = lenguajeDe(b);
  if (langA && langA !== langB) return 0.2;
  const A = palabrasClave(a), B = palabrasClave(b);
  if (!A.length || !B.length) return base;
  const compartidas = B.filter(p => A.some(q => mismaPalabra(p, q)));
  if (!compartidas.some(p => p.length >= 5)) return base;
  const dentro = compartidas.length / B.length;
  const sobra = compartidas.length / A.length;
  return Math.max(base, 0.55 + 0.25 * dentro + 0.2 * sobra) + base * 0.01;
}

let plano = { modelo: null, puntos: [] };

function aplanar(m) {
  const ejes = [];
  for (let e = 0; e < 2; e++) {
    let eje = Array.from({ length: DIM_PALABRA }, (_, d) => Math.sin(d + 1 + e * 7));
    for (let vuelta = 0; vuelta < 25; vuelta++) {
      const nuevo = new Array(DIM_PALABRA).fill(0);
      for (const v of m.vectores) {
        let p = 0;
        for (let d = 0; d < DIM_PALABRA; d++) p += v[d] * eje[d];
        for (let d = 0; d < DIM_PALABRA; d++) nuevo[d] += p * v[d];
      }
      for (const otro of ejes) {
        const p = nuevo.reduce((s, x, d) => s + x * otro[d], 0);
        for (let d = 0; d < DIM_PALABRA; d++) nuevo[d] -= p * otro[d];
      }
      const largo = Math.hypot(...nuevo) || 1;
      eje = nuevo.map(x => x / largo);
    }
    ejes.push(eje);
  }
  return m.vectores.map(v => ejes.map(eje => eje.reduce((s, x, d) => s + x * v[d], 0)));
}

function dibujarTodas(w, h) {
  if (plano.modelo !== modelo) plano = { modelo, puntos: aplanar(modelo) };
  const xs = plano.puntos.map(p => p[0]), ys = plano.puntos.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const ex = (w - 60) / (Math.max(...xs) - x0 || 1), ey = (h - 60) / (Math.max(...ys) - y0 || 1);
  const letra = Math.max(1.6, 11 / camara.z);
  const cercanas = new Set(parecidas(modelo, palabraVista, 12).map(x => x.p).concat(palabraVista));
  nodos = [];
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = `${letra}px system-ui, sans-serif`;
  plano.puntos.forEach((p, i) => {
    const x = 30 + (p[0] - x0) * ex, y = 30 + (p[1] - y0) * ey, palabra = modelo.palabras[i];
    const fuerte = cercanas.has(palabra);
    g.fillStyle = fuerte ? '#fbbf24' : '#38bdf8';
    g.beginPath();
    g.arc(x, y, (fuerte ? 4 : 2) / Math.sqrt(camara.z), 0, 7);
    g.fill();
    const visible = x * camara.z + camara.x > -50 && x * camara.z + camara.x < w && y * camara.z + camara.y > 0 && y * camara.z + camara.y < h;
    if (visible && (camara.z > 3 || i < 120 || fuerte)) {
      g.fillStyle = fuerte ? '#fde68a' : '#cbd5e1';
      g.fillText(palabra, x + 4 / camara.z, y);
    }
    nodos.push({ x, y, ancho: 8 / camara.z, palabra });
  });
}

function dibujarPalabras(w, h) {
  if (verTodo && modelo) return dibujarTodas(w, h);
  nodos = [];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '14px system-ui, sans-serif';
  g.fillStyle = colorTema('--suave');
  g.fillText(lectora ? `La red está leyendo tus documentos: ${Math.round(avanceLectura * 100)}% · ${lectora.vocabulario.length} palabras (antes ${lectora.antes})`
    : modelo ? `Aprendió ${modelo.palabras.length} palabras leyendo. Haz clic en una para explorarla.`
      : 'Todavía no ha leído suficiente.', w / 2, 20);
  const vecinas = modelo ? parecidas(modelo, palabraVista, 12) : [];
  if (modelo && !vecinas.length) palabraVista = modelo.palabras[20] || modelo.palabras[0];
  const centro = { x: w / 2, y: h / 2 + 12 };
  const radio = Math.min(w, h) / 2 - 60;
  const pastilla = (texto, x, y, fuerte) => {
    const ancho = g.measureText(texto).width + 24;
    g.beginPath();
    g.roundRect(x - ancho / 2, y - 15, ancho, 30, 15);
    g.fillStyle = fuerte ? '#4c2fa6' : '#14213f';
    g.fill();
    g.strokeStyle = fuerte ? '#a78bfa' : '#38bdf8';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = '#fff';
    g.fillText(texto, x, y + 1);
    nodos.push({ x, y, ancho, palabra: texto });
  };
  const puestos = vecinas.map((v, i) => {
    const angulo = i / vecinas.length * Math.PI * 2 - Math.PI / 2;
    const largo = radio * (0.55 + (1 - Math.max(0, v.s)) * 0.9);
    return { ...v, x: centro.x + Math.cos(angulo) * largo * 1.5, y: centro.y + Math.sin(angulo) * Math.min(largo, radio) };
  });
  for (const v of puestos) {
    g.strokeStyle = `rgba(56,189,248,${Math.max(0.15, v.s)})`;
    g.lineWidth = Math.max(0.5, v.s * 4);
    g.beginPath();
    g.moveTo(centro.x, centro.y);
    g.lineTo(v.x, v.y);
    g.stroke();
    g.fillStyle = colorTema('--suave');
    g.fillText(`${Math.round(v.s * 100)}%`, (centro.x + v.x) / 2, (centro.y + v.y) / 2);
  }
  for (const v of puestos) pastilla(v.p, v.x, v.y, false);
  if (vecinas.length) pastilla(palabraVista, centro.x, centro.y, true);
  g.textAlign = 'left';
}

function verGrafo(cual) {
  if (cual !== modo) { camara = { x: 0, y: 0, z: 1 }; camaraManual = false; }
  modo = cual;
  $('verRed').classList.toggle('suave', cual !== 'red');
  $('verIdeas').classList.toggle('suave', cual !== 'ideas');
  $('verSumas').classList.toggle('suave', cual !== 'sumas');
  $('verMapa').classList.toggle('suave', cual !== 'mapa');
  $('verDeducir').classList.toggle('suave', cual !== 'deducir');
  $('verPalabras').classList.toggle('suave', cual !== 'palabras');
  $('soloRed').style.display = cual === 'red' ? 'contents' : 'none';
  $('detalle').textContent = {
    red: 'Pasa el mouse sobre una neurona para ver su número.',
    ideas: 'Línea continua: se lo dijiste. Línea amarilla punteada: lo dedujo ella.',
    sumas: 'Verde: acierta. Rojo: falla. Pasa el mouse sobre un cuadro.',
    palabras: 'Pregunta en el chat: que palabras se parecen a lista',
    deducir: 'Haz clic en el dibujo para ver otros ejemplos del examen.',
    mapa: 'Unidas: suelen aparecer juntas. Mismo color: mismo grupo. Pasa el mouse sobre una palabra.'
  }[cual];
  dibujar();
  if (cual === 'red') graficaError();
}
$('verRed').onclick = () => verGrafo('red');
$('verIdeas').onclick = () => verGrafo('ideas');
$('verSumas').onclick = () => verGrafo('sumas');
$('verPalabras').onclick = () => verGrafo('palabras');
$('verDeducir').onclick = () => verGrafo('deducir');
lienzo.onclick = e => {
  if (modo === 'palabras') {
    const m = enDibujo(e);
    const n = nodos.find(n => Math.abs(n.x - m.x) < n.ancho / 2 && Math.abs(n.y - m.y) < 15);
    if (n) { palabraVista = n.palabra; dibujar(); }
    return;
  }
  if (modo !== 'deducir') return;
  for (const t of TAREAS) delete ejemplos3[t.id];
  dibujar();
};
$('verMapa').onclick = () => verGrafo('mapa');
$('verTodo').onclick = () => {
  verTodo = !verTodo;
  $('verTodo').textContent = verTodo ? 'Ver menos' : 'Ver todo';
  camara = { x: 0, y: 0, z: 1 };
  if (modo === 'red') verGrafo('palabras');
  else dibujar();
};
function encajarRed() {
  const [w, h] = ajustar(lienzo);
  const altoNecesario = Math.max(h, red.letras.length * 14) + 20;
  const z = Math.max(0.1, Math.min(1, (h - 20) / altoNecesario));
  camara = { z, x: w * (1 - z) / 2, y: h * (1 - z) / 2 };
}
function irAlCentro() {
  if (modo === 'red' && red) encajarRed();
  else camara = { x: 0, y: 0, z: 1 };
  camaraManual = false;
  dibujar();
  if (modo === 'red') graficaError();
}
$('centrar').onclick = irAlCentro;
$('ampliar').onclick = () => {
  const grande = document.querySelector('main').classList.toggle('grande');
  $('ampliar').textContent = grande ? 'Volver al chat' : 'Ampliar grafo';
  dibujar();
  if (modo === 'red') graficaError();
};

function usarRazon(mensaje) {
  const pregunta = leerPregunta(mensaje);
  if (pregunta) {
    const buenos = hechos.filter(h => !hechoDudoso(h));
    const respuesta = razonar(buenos, pregunta);
    if (!respuesta) return false;
    burbuja(respuesta, 'ia');
    const usado = pregunta.tipo === 'sino' && deducir(buenos, pregunta.s).find(d =>
      (pregunta.r === 'es' ? d.r === 'es' || d.r === 'clase' : d.r === pregunta.r)
      && (igual(d.o, pregunta.o) || igual(d.o, singular(pregunta.o))));
    camino = usado ? usado.porque : [];
    if (camino.length) verGrafo('ideas');
    return true;
  }
  const hecho = leerHecho(mensaje);
  if (/^(que|quien|quienes|cual|cuales|donde|cuando|como|cuanto|cuanta|cuantos|cuantas|por que)\b/.test(limpiar(mensaje))) return false;
  if (!hecho) {
    if (!mensaje.includes('?') && /\bno (es|son|tiene|tienen|puede|pueden)\b/i.test(mensaje)) {
      burbuja('Escríbelo en positivo (lo que es, tiene o puede) y lo guardo.', 'ia');
      return true;
    }
    return false;
  }
  if (hechos.some(h => igual(h.s, hecho.s) && h.r === hecho.r && igual(h.o, hecho.o))) {
    burbuja('Eso ya me lo habías contado.', 'ia');
    return true;
  }
  const nuevos = agregarHecho(hecho, 'Me contaron');
  burbuja(`Anotado: ${decirHecho(hecho)}.`, 'ia');
  if (nuevos.length) burbuja(`Deduje que ${unir(nuevos.slice(0, 5))}.`, 'ia');
  verGrafo('ideas');
  return true;
}

function agregarHecho(hecho, origen) {
  const antes = descubrimientos(hechos).map(decirHecho);
  hechos.push(hecho);
  const nuevos = descubrimientos(hechos).map(decirHecho).filter(t => !antes.includes(t));
  anotar(`${origen} que ${decirHecho(hecho)}.` + (nuevos.length ? ` Deduje que ${unir(nuevos)}.` : ''));
  guardar();
  return nuevos;
}

const yaSabe = x => hechos.some(h => igual(h.s, x.s) && h.r === x.r && igual(h.o, x.o));

const MOJIBAKE = /Ã|Â|\uFFFD/;
const DUDOSO = /^(buen|mal|do|siguiente|resto|tema|ejemplo|tabla|cifra|instruccion|estrategia|ataque|linea|pagina|parte|caso|forma|manera|contenido|resultado|valor)$/;
const VERBO_EN_SUJETO = /\b(indica|indican|muestra|muestran|significa|significan|quiere|quieren|decir|hace|hacen|tiene|tienen|puede|pueden|ser|esta|estan)\b/;
function hechoDudoso(h) {
  const texto = `${h.s} ${h.o}`;
  return MOJIBAKE.test(texto) || /\d/.test(texto) || texto.length < 5
    || h.s.split(' ').length > 3 || h.o.split(' ').length > 3
    || DUDOSO.test(h.s.split(' ')[0]) || DUDOSO.test(h.o.split(' ')[0])
    || VERBO_EN_SUJETO.test(h.s);
}

let documentosSesion = [];

async function leerLibros() {
  if (!puedeGuardar) return;
  let libros;
  try { libros = await (await fetch('/libros')).json(); } catch { return; }
  libros = libros.filter(l => !esPdfCrudo(l.texto));
  for (const l of libros) l.texto = arreglarTexto(l.texto);
  const todos = libros.concat(documentosSesion);
  textosLeidos = todos;
  const huella = todos.map(l => l.nombre + l.texto.length).join('|');
  if (huella === huellaLibros) return;
  if (ocupada) return;
  huellaLibros = huella;
  frasesLeidas = partirEnFrases(todos);
  estudiarPalabras(todos);
  let codigoNuevo = false;
  for (const tema of Object.keys(CODIGO)) {
    for (const e of ejemplosDeCodigo(todos, tema)) {
      if (!codigoAprendido.some(c => c.codigo === e.codigo)) { codigoAprendido.push({ ...e, tema }); codigoNuevo = true; }
    }
  }
  if (codigoNuevo) guardar();
  let leccionNueva = false;
  const yaSabe = new Set(pares.map(p => p.q));
  for (const { nombre, texto } of todos) {
    if (/^(carpeta|pdf|internet|imagen) /.test(nombre)) continue;
    const esCurso = /^curso /i.test(nombre);
    for (const par of leerDatos(texto)) {
      const anteriores = aprendido.filter(p => p.q === par.q);
      if (anteriores.length) {
        if (anteriores.some(p => p.u)) continue;
        const mejor = anteriores.reduce((a, b) => (b.a.length > a.a.length ? b : a), anteriores[0]);
        if (esCurso && par.a.length > mejor.a.length) {
          aprendido = aprendido.filter(p => p.q !== par.q).concat({ ...par, d: true, c: true });
          leccionNueva = true;
        } else if (esCurso) {
          let marcado = false;
          for (const p of anteriores) if (!p.c) { p.c = true; marcado = true; }
          if (marcado) leccionNueva = true;
        }
        continue;
      }
      if (yaSabe.has(par.q)) continue;
      yaSabe.add(par.q);
      aprendido.push({ ...par, d: true, ...(esCurso ? { c: true } : {}) });
      leccionNueva = true;
      anotar(`Leí en ${nombre} cómo responder "${par.q}".`);
    }
  }
  if (leccionNueva) { pares = juntarPares(); guardar(); }
}

function recordar(mensaje) {
  const deRespuestas = pares.flatMap(p => {
    const lang = typeof lenguajeDe !== 'undefined' ? (lenguajeDe(p.q) || lenguajeDe(p.a)) : null;
    return partirEnFrases([{ nombre: p.q, texto: p.a }])
      .map(f => ({ ...f, deRespuesta: true, lang, palabras: new Set([...claves(p.q), ...f.palabras]) }));
  });
  const r = contestar(deRespuestas.concat(frasesLeidas), mensaje);
  const buscadas = claves(mensaje);
  const datos = hechos.filter(h => !hechoDudoso(h) && !/^\d/.test(h.s) && buscadas.length && buscadas.every(p => claves(h.s + ' ' + h.o).includes(p))).slice(0, 3);

  if (r.frase) {
    const pideCompleto = /programa|codigo|c[oó]digo|script|crud|ejemplo|clase|funcion|funci[oó]n/i.test(mensaje);
    if (r.frase.deRespuesta && pideCompleto) {
      const p = pares.find(x => x.q === r.frase.nombre);
      if (p && p.a.length > r.frase.frase.length) {
        burbuja(p.a, 'ia');
        return true;
      }
    }
    burbuja(r.frase.frase, 'ia');
    return true;
  }
  if (datos.length) {
    burbuja(`Sé que ${unir(datos.map(decirHecho))}.`, 'ia');
    return true;
  }
  const cercana = buscadas.length ? buscarPorSentido(mensaje) : null;
  if (cercana) {
    burbuja(`Esto es lo más cercano que tengo, te sirve: ${cercana}`, 'ia');
    return true;
  }
  if (r.conozco) {
    burbuja(`De "${r.tema}" hay bastante leído; indica qué parte quieres y la explico con lo que sé.`, 'ia');
    return true;
  }
  return false;
}

function vocabulario() {
  const cuenta = new Map();
  const textos = [
    ...pares.map(p => p.q + ' ' + p.a),
    ...hechos.map(h => h.s + ' ' + h.o),
    ...frasesLeidas.map(f => f.frase)
  ];
  for (const t of textos) for (const p of limpiar(t).split(' ')) cuenta.set(p, (cuenta.get(p) || 0) + 1);
  return cuenta;
}

function revisarSuma(afirmacion) {
  const m = afirmacion.toLowerCase().match(/^\D*?(\d+)\s*(?:\+|más|mas)\s*(\d+)\s*(?:es|son|=|igual a)?\s*(\d+)\s*\.?$/);
  if (!m) return false;
  const [a, b, dicho] = m.slice(1).map(Number);
  if (a > TOPE || b > TOPE) return false;
  const creo = adivinarSuma(sumas, a, b).resultado;
  if (creo === dicho) burbuja(`Sí, yo también creo que ${a} + ${b} = ${dicho}.`, 'ia');
  else burbuja(`No estoy de acuerdo: por lo que aprendí, ${a} + ${b} = ${creo}, no ${dicho}. No lo guardo.`, 'ia');
  return true;
}

function revisarMemoria(mensaje) {
  const m = limpiar(mensaje).match(/^(?:(?:que es|que sabes de|que sabes sobre|hablame de|hablame sobre) )?(?:(?:un|una|el|la) )?(.+)$/);
  if (!m || m[1].split(' ').length > 3) return false;
  const tema = claves(corregirDedo(m[1], vocabulario()));
  if (!tema.length) return false;
  const exacta = pares.find(p => p.q === limpiar(mensaje));
  if (exacta && exacta.a.length < 60) return false;
  const ensenada = exacta || pares.find(p => p.q === m[1]);
  if (ensenada) {
    burbuja(ensenada.a, 'ia');
    return true;
  }
  const deLecciones = pares.flatMap(p => partirEnFrases([{ nombre: p.q, texto: p.a }])
    .map(f => ({ ...f, deRespuesta: true, palabras: new Set([...claves(p.q), ...f.palabras]) })));
  const datos = hechos.filter(h => !hechoDudoso(h) && !/^\d/.test(h.s) && tema.every(p => claves(h.s).includes(p))).slice(0, 4);
  let respuesta = componer(deLecciones.concat(frasesLeidas), tema);
  if (!respuesta) return false;
  if (datos.length) respuesta += '\n\nDatos que me contaron:\n' + datos.map(decirHecho).join('\n');
  burbuja(respuesta, 'ia');
  return true;
}

let oido = null;
let ultimoTema = '';
const MODIFICADORES = new Set('completo completa completar grande largo avanzado simple sencillo corto pequeno mas menos otro otra ejemplo sigue continua'.split(' '));
let ultimaDicha = '';
let ultimoExplicado = '';
let ultimoPide = '';
const contadas = new Set();
const INICIOS = { definicion: 'que es', ejemplo: 'ejemplo de', utilidad: 'para que sirve', como: 'como usar' };

let textosLeidos = [];

function ejemploDeDocumentos(tema, como) {
  const vistos = new Map();
  codigoAprendido.filter(e => e.tema === tema && codigoSano(e.codigo))
    .concat(ejemplosDeCodigo(textosLeidos, tema))
    .forEach(e => vistos.set(e.codigo, e));
  const todos = [...vistos.values()].filter(e => !contadas.has(e.codigo))
    .sort((a, b) => a.codigo.length - b.codigo.length);
  const largo = ultimaDicha.length;
  const elegir = lista => como === 'grande' ? lista.find(e => e.codigo.length > largo * 1.4 + 40)
    : como === 'corto' ? lista.filter(e => e.codigo.length < largo * 0.7).pop()
      : lista.find(e => e.codigo.length >= 90) || lista[0];
  const elegido = elegir(todos.filter(e => e.curado || /^curso /i.test(e.doc || '')))
    || elegir(todos.filter(e => !e.dudoso)) || elegir(todos);
  if (!elegido) return false;
  contadas.add(elegido.codigo);
  ultimaDicha = elegido.codigo;
  burbuja(`${elegido.codigo}\n\n(Copiado de "${elegido.doc}". No lo he probado.)`, 'ia');
  return true;
}

const RUTAS = {
  crud: ['que significa crud', 'ejemplo de crud en php', 'como hacer un crud en php paso a paso',
    'dame un programa que haga un crud con php', 'hazme un crud en php',
    'programa que haga un crud con python', 'crud en python',
    'programa que haga un crud con node', 'programa que haga un crud con javascript'],
  xampp: ['que es xampp', 'para que sirve xampp', 'como instalar xampp',
    'como arrancar apache y mysql en xampp', 'como crear una base de datos en phpmyadmin',
    'como hacer un crud en xampp paso a paso', 'dame un crud con xampp', 'dame un crud en xammp'],
  kali: ['que es kali', 'para que sirve kali', 'como instalar kali', 'que herramientas tiene kali',
    'cuales son las fases de un pentest', 'que es reconocimiento', 'como usar nmap', 'que es enumeracion',
    'como usar gobuster', 'que es analisis de vulnerabilidades', 'como usar nikto', 'que es explotacion',
    'como usar metasploit', 'que es postexplotacion', 'como escalar privilegios en linux', 'que es pivoting',
    'que es un reverse shell', 'como usar netcat', 'que es osint', 'como hacer un informe de pentest'],
  nmap: ['que es nmap', 'para que sirve nmap', 'como se usa nmap', 'como escaneo una red con nmap',
    'como escaneo todos los puertos con nmap', 'como detecto el sistema operativo con nmap',
    'como uso los scripts de nmap', 'como escaneo udp con nmap', 'como hago un escaneo sigiloso con nmap',
    'como guardo la salida de nmap'],
  metasploit: ['que es metasploit', 'para que sirve metasploit', 'como usar metasploit', 'que es un payload',
    'que es meterpreter', 'como usar msfvenom', 'que es un exploit', 'que es un modulo auxiliar'],
  web: ['que es owasp top 10', 'que es sql injection', 'como usar sqlmap', 'que es xss', 'que es csrf',
    'que es ssrf', 'que es lfi', 'como usar burp suite', 'como usar gobuster', 'como usar ffuf', 'como usar nikto'],
  sql: ['que es sql', 'que es una consulta select', 'que es una inyeccion sql', 'como usar sqlmap',
    'que es una base de datos relacional', 'que es un indice', 'que es una clave primaria', 'que es un join'],
  redes: ['que es una red', 'que es una ip', 'que es un puerto', 'que es tcp', 'que es udp', 'que es dns',
    'que es un router', 'que es un firewall', 'que es una vpn'],
  ciberseguridad: ['que es ciberseguridad', 'que es hacking etico', 'cuales son las fases de un pentest',
    'que es un cve', 'que es un exploit', 'que es un zero day', 'que es un siem', 'que es blue team',
    'que es red team', 'que es un ctf'],
  hacking: ['que es hacking etico', 'cuales son las fases de un pentest', 'que es reconocimiento',
    'que es enumeracion', 'que es analisis de vulnerabilidades', 'que es explotacion', 'que es postexplotacion',
    'que es pivoting', 'que es una superficie de ataque', 'como defender una red pequena',
    'como practicar hacking etico en casa'],
  php: ['que es php', 'para que sirve php', 'como se usa php', 'como instalar php', 'que es una variable en php',
    'que es un array en php', 'que es un foreach en php', 'que es una clase en php', 'como conectar php con mysql',
    'que es pdo', 'como preparar una consulta en php', 'que es composer', 'que es laravel', 'ejemplo de php'],
  python: ['que es python', 'para que sirve python', 'como se usa python', 'que es una lista en python',
    'que es un diccionario en python', 'que es una funcion en python', 'que es un decorador en python',
    'que es un generador en python', 'como leer un archivo en python', 'como usar requests en python',
    'como usar pytest', 'que es un entorno virtual', 'que es pip', 'como usar python para pentest',
    'como usar scapy'],
  html: ['que es html', 'para que sirve html', 'como se usa html', 'que es una etiqueta en html',
    'que es el doctype', 'que es una semantica en html', 'que es un formulario en html', 'que es una tabla en html',
    'como insertar imagenes en html', 'como enlazar paginas en html', 'que es accesibilidad en html', 'ejemplo de html'],
  css: ['que es css', 'para que sirve css', 'como se usa css', 'que es un selector en css', 'que es el modelo de caja',
    'que es flexbox', 'que es grid', 'que es una media query', 'que es una variable en css',
    'que es una transicion en css', 'como centrar un div con css', 'ejemplo de css'],
  node: ['que es node', 'para que sirve node', 'como se usa node', 'como instalar node', 'que es npm',
    'que es package.json', 'que es un modulo en node', 'que es express', 'como crear un servidor con node',
    'que es event loop', 'que es un stream en node', 'como proteger una api node'],
  typescript: ['que es typescript', 'para que sirve typescript', 'como se usa typescript', 'como instalar typescript',
    'que es una interfaz en typescript', 'que es un tipo union en typescript', 'que es un generico en typescript',
    'que es tsconfig', 'como compilar typescript', 'que es un tipo unknown'],
  javascript: ['que es javascript', 'para que sirve javascript', 'como se usa javascript', 'que es una variable en javascript',
    'que es una funcion en javascript', 'que es un objeto en javascript', 'que es un array en javascript',
    'que es una promesa en javascript', 'que es async await en javascript', 'que es el dom',
    'como manejar eventos en javascript', 'que es un closure en javascript'],
  ajax: ['que es ajax', 'para que sirve ajax', 'como se usa ajax', 'que es xmlhttprequest', 'que es la api fetch',
    'como hacer una peticion get con ajax', 'como hacer una peticion post con ajax', 'que es json',
    'como manejar errores en ajax', 'que es cors', 'como usar ajax de forma segura'],
  jquery: ['que es jquery', 'para que sirve jquery', 'como se usa jquery', 'como seleccionar elementos con jquery',
    'como manejar eventos con jquery', 'que es ready en jquery', 'como hacer ajax con jquery',
    'como animar con jquery', 'que es un plugin de jquery', 'ejemplo de jquery'],
  vue: ['que es vue', 'para que sirve vue', 'como se usa vue', 'como instalar vue', 'que es una directiva en vue',
    'que es v-model', 'que es v-if', 'que es v-for', 'que es un componente en vue', 'que son las props en vue',
    'que es un emit en vue', 'que es la composition api', 'que es un computed en vue', 'que es vue router',
    'que es pinia', 'como usar vue de forma segura']
};

function ampliarTema(limpio) {
  const vocab = vocabulario();
  const tema = limpio.split(' ').find(p => p.length > 2 && !DE_PEDIR.has(p) && !MODIFICADORES.has(p)
    && vocab.has(p) && !/^(ampli|apli|profundi|sabes|todo|con|que|favor)/.test(p)) || ultimoTema;
  if (!tema) return burbuja('Falta el tema: kali, nmap, metasploit, sqlmap, python…', 'ia');
  ultimoTema = tema;
  const claveRuta = Object.keys(RUTAS).find(k => limpiar(tema).includes(k));
  const preguntasRuta = claveRuta ? RUTAS[claveRuta] : [];
  const ruta = preguntasRuta
    .map(q => pares.find(p => p.q === q))
    .filter(Boolean)
    .filter(p => !contadas.has(p.a))
    .map(p => sinLimites(p.a));
  const ensenado = ruta.length ? ruta
    : [tema, `que es ${tema}`, `para que sirve ${tema}`, `como usar ${tema}`, `como se usa ${tema}`, `ejemplo de ${tema}`]
      .map(q => pares.find(p => p.q === q)).filter(Boolean).map(p => sinLimites(p.a));
  const buscadas = claves(tema);
  const leido = ruta.length ? [] : frasesLeidas
    .filter(f => !f.nombre.startsWith('carpeta ') && buscadas.every(p => f.palabras.has(p)) && esFraseLimpia(f.frase) && /^\p{Lu}/u.test(f.frase))
    .sort((a, b) => limpiar(a.frase).indexOf(buscadas[0]) - limpiar(b.frase).indexOf(buscadas[0]))
    .map(f => f.frase);
  const norm = f => limpiar(f).replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
  const vistas = new Set([...contadas].filter(k => k.startsWith('ampliado ')).map(k => norm(k.slice(9))));
  const unicas = [];
  for (const f of ensenado.concat(leido)) {
    const k = norm(f);
    if (!k || vistas.has(k)) continue;
    if (unicas.some(u => parecidoTexto(u, f) > 0.84)) continue;
    unicas.push(f);
    vistas.add(k);
  }
  let tanda;
  if (ruta.length) {
    if (!aprendizaje.ampliado) aprendizaje.ampliado = {};
    const ya = aprendizaje.ampliado[claveRuta] || 0;
    tanda = [];
    for (let i = 0; i < ruta.length && tanda.length < 3; i++) {
      const f = ruta[(ya + i) % ruta.length];
      if (!tanda.some(x => parecidoTexto(x, f) > 0.84)) tanda.push(f);
    }
    aprendizaje.ampliado[claveRuta] = (ya + Math.max(1, tanda.length)) % ruta.length;
  } else {
    tanda = unicas.slice(0, Math.min(4, sinTope(AJUSTES.ampliar)));
  }
  if (!tanda.length) {
    const paso = [`ejemplo de ${tema}`, `como se usa ${tema}`, `para que sirve ${tema}`]
      .map(q => pares.find(p => p.q === q)).find(Boolean);
    if (paso) return burbuja(`Siguiente nivel de ${tema}:\n\n${sinLimites(paso.a)}\n\nTambién puedes pedir "otro ejemplo" o "explícame paso a paso".`, 'ia');
    return burbuja(`Ya mostré todo lo que tengo de ${tema}. Para ampliar hace falta un documento, un comando o una pregunta concreta.`, 'ia');
  }
  for (const f of tanda) contadas.add('ampliado ' + f);
  ultimaDicha = tanda[tanda.length - 1];
  const quedan = ruta.length ? (ruta.length - (aprendizaje.ampliado[claveRuta] || 0)) : Math.max(0, unicas.length - tanda.length);
  return burbuja(`Sobre ${tema}:\n\n• ${tanda.join('\n• ')}` + (quedan > 0 ? `\n\n(Me quedan ${quedan}. Escribe "profundiza" o "amplía" para seguir.)` : ''), 'ia');
}

function darEjemplo(tema, dicho = '') {
  const t = tema;
  if (!t) return false;
  ultimoTema = t;
  const pedir = [`ejemplo de ${t}`, `otro ejemplo de ${t}`, `un ejemplo de ${t}`, `ejemplo ${t}`,
    `mas ejemplos de ${t}`, `tercer ejemplo de ${t}`, `ejemplo avanzado de ${t}`];
  const candidatos = pedir.map(q => pares.find(p => p.q === q)).filter(Boolean).map(p => sinLimites(p.a));
  const clavesTema = claves(t);
  const deDocs = frasesLeidas
    .filter(f => clavesTema.every(k => f.palabras.has(k))
      && /(?:^|\s)(?:sudo\s+)?(?:nmap|msfconsole|msfvenom|hydra|sqlmap|gobuster|ffuf|nikto|nc|netcat|john|hashcat|aircrack-ng|airmon-ng|airodump-ng|tcpdump|responder|proxychains|crackmapexec|enum4linux|smbclient|searchsploit|curl|wget|python|chmod|find|grep)\b/i.test(f.frase)
      && /--?\w|\b(?:\d{1,3}\.){3}\d{1,3}\b|\$ |http:\/\//.test(f.frase))
    .map(f => f.frase);
  const unicos = [];
  for (const c of candidatos.concat(deDocs)) {
    if (!unicos.some(u => parecidoTexto(u, c) > 0.82)) unicos.push(c);
  }
  if (unicos.length) {
    const elegido = unicos.find(c => !contadas.has(c)) || unicos[0];
    contadas.add(elegido);
    ultimaDicha = elegido;
    ultimoPide = 'ejemplo';
    burbuja(elegido + (unicos.length > 1 ? `\n\n(Ejemplo de ${t}. Escribe "otro ejemplo" si quieres el siguiente.)` : ''), 'ia');
    return true;
  }
  if (typeof ejemploDeDocumentos === 'function' && ejemploDeDocumentos(t, 'otro')) return true;
  const uso = pares.find(p => p.q === `como se usa ${t}`) || pares.find(p => p.q === `como usar ${t}`);
  if (uso) {
    contadas.add(uso.a);
    ultimaDicha = uso.a;
    burbuja(`Ejemplo de ${t}: ${sinLimites(uso.a)}`, 'ia');
    return true;
  }
  return false;
}

function seguirHilo(mensaje) {
  const limpio = limpiar(mensaje);
  const dicho = sinMuletillas(limpio) || limpio;

  const cambio = limpio.match(/^(?:(?:y|pero)\s+)?(?:con|en|usando|usa)\s+([a-z0-9+#.]+)\s*\??$/i);
  if (cambio) {
    const v = vocabulario();
    const alias = { py: 'python', js: 'javascript', ts: 'typescript', nodejs: 'node', php: 'php', sql: 'sql' };
    let lang = limpiar(cambio[1]);
    lang = alias[lang] || (v.has(lang) ? lang : corregirDedo(lang, v));
    if (lang) {
      ultimoTema = lang;
      const esCrud = /crud|insert into|prepare\(|create table/i.test(ultimaDicha || '');
      const candidatas = esCrud
        ? [`programa que haga un crud con ${lang}`, `dame un programa en ${lang} que haga un crud`, `crud en ${lang}`]
        : [`programa en ${lang}`, `ejemplo de ${lang}`, `que es ${lang}`];
      const hallada = candidatas.map(q => pares.find(p => p.q === q)).find(Boolean);
      if (hallada) {
        contadas.add(hallada.a);
        ultimaDicha = hallada.a;
        burbuja(hallada.a, 'ia');
        return true;
      }
    }
  }

  const pideEjemplo = /^(?:(?:y|pero|dame|ponme|hazme|quiero|muestrame|un|uno|una|que|otros?|otras?|mas|algun|alguno|algunos|el|los|de|siguiente) )*(?:otros? |mas |nuevos? )?(?:ejemplos?|casos?|muestras?)(?: .*)?$/.test(dicho);
  if (pideEjemplo) {
    const vocab = vocabulario();
    const RUIDO = new Set(['que', 'otros', 'otras', 'otro', 'otra', 'mas', 'nuevo', 'nuevos', 'nueva', 'nuevas',
      'ejemplo', 'ejemplos', 'caso', 'casos', 'muestra', 'muestras', 'dame', 'dime', 'quiero', 'un', 'una',
      'el', 'la', 'los', 'las', 'de', 'del', 'siguiente', 'algun', 'alguno', 'algunos', 'ensename', 'muestrame']);
    const temaDicho = dicho.split(' ')
      .filter(p => p.length > 1 && !DE_PEDIR.has(p) && !RUIDO.has(p))
      .map(p => vocab.has(p) ? p : corregirDedo(p, vocab))
      .filter(p => vocab.has(p))
      .join(' ');
    const tema = temaDicho || ultimoTema;
    if (tema) ultimoTema = tema;
    if (tema && darEjemplo(tema, dicho)) return true;
  }

  if (ultimoTema && limpio.split(' ').length === 1 && MODIFICADORES.has(limpio)) {
    if (/^(ejemplo|otro|otra)$/.test(limpio)) {
      if (darEjemplo(ultimoTema)) return true;
    }
    ampliarTema(limpio);
    return true;
  }

  if (limpio.split(' ').length <= 8 && /\b(amplia|ampliame|aplia|apliame|amplie|amplialo|profundiza|profundizame|profundiza|desarrolla|desarrollame|explica mas|cuentame mas|sigue explicando|continua)\b/.test(limpio)) {
    ampliarTema(limpio);
    return true;
  }
  if (pares.some(p => p.q === limpio)) return false;

  const asiente = /^(si|ok|okey|vale|claro|listo|exacto|entiendo|perfecto|de acuerdo|asi es)\b/.test(limpio)
    && !/\b(que|como|dame|dime|cual|donde|cuando|porque|ejemplo|explica|cuentame|muestra|quiero)\b/.test(limpio);
  if (!pendiente && !mensaje.includes('?') && ultimoTema && limpio.split(' ').length <= 8 && asiente) {
    if (ampliarTema(ultimoTema)) return true;
    if (darEjemplo(ultimoTema)) return true;
    return burbuja(`Tema actual: ${ultimoTema}. Puedes preguntar "cómo se usa ${ultimoTema}" o agregar un dato nuevo.`, 'ia');
  }  const m = dicho.match(/^(?:(?:y|pero|dame|ponme|hazme|quiero|muestrame|un|uno|una|ejemplo|algo|otro|otra) )*(mas (grande|largo|completo|extenso|avanzado|corto|simple|sencillo|facil|pequeno)|otro|otra|otro ejemplo|uno mas)$/);
  if (!m || pares.some(p => p.q === limpio)) return false;
  if (!ultimoTema) { burbuja('¿Sobre qué tema?', 'ia'); return true; }
  const pide = dicho.includes('ejemplo') ? 'ejemplo' : ultimoPide || 'ejemplo';
  const corto = /^(corto|simple|sencillo|facil|pequeno)$/.test(m[2] || '');
  const grande = Boolean(m[2]) && !corto;
  const inicio = INICIOS[pide];
  const validas = [`${inicio} ${ultimoTema}`, `otro ${inicio} ${ultimoTema}`, `${inicio.replace('ejemplo', 'ejemplo grande')} ${ultimoTema}`];
  const otra = pares.filter(p => validas.includes(p.q) && p.a !== ultimaDicha)
    .find(p => (grande ? p.a.length > ultimaDicha.length : corto ? p.a.length < ultimaDicha.length : !contadas.has(p.a)));
  if (otra) {
    contadas.add(otra.a);
    ultimaDicha = otra.a;
    burbuja(otra.a, 'ia');
  } else if (pide !== 'ejemplo' || !ejemploDeDocumentos(ultimoTema, grande ? 'grande' : corto ? 'corto' : 'otro')) {
    const cual = grande ? 'más grande' : corto ? 'más corto' : 'más';
    burbuja(pide === 'ejemplo'
      ? `No tengo un ejemplo ${cual} de ${ultimoTema}. Escribe uno y lo guardo.`
      : `Sobre ${ultimoTema} se puede ampliar: pídeme "amplía ${ultimoTema}".`, 'ia');
  }
  return true;
}

function pruebaDeAprendizaje() {
  const cursos = deCurso();
  const deCursos = pares.filter(p => cursos.has(p.q)).length;
  const libros = textosLeidos.filter(l => /^curso /i.test(l.nombre)).length;
  const ultimas = pares.slice(-3).map(p => `"${p.q}"`).join(', ');
  burbuja('Cómo comprobarlo:\n\n' +
    `- Respuestas guardadas ahora mismo: ${pares.length}.\n` +
    `- Vienen de cursos: ${deCursos}.\n` +
    `- Libros de curso leídos: ${libros}.\n` +
    `- Lo último que aprendí: ${ultimas}.\n\n` +
    'Prueba en dos pasos:\n' +
    '1. Escribe: flurbox zintario es una pieza de laboratorio.\n' +
    '2. Pregunta: ¿qué es flurbox zintario?\n' +
    'Después cierra la página, ábrela de nuevo y repite la pregunta. Si la respuesta sigue ahí, quedó guardada en memoria.', 'ia');
}

const QUEJA = /(no me (ayudas|sirve|respondes|explicas|entiendes|das|has ayudado)|no (me )?(diste|has dado|das) (el|un) ejemplo|me estas (mintiendo|enganiando)|no es lo que (pedi|pregunte)|eso no (me )?(ayuda|sirve)|no entiendo nada|explicame mejor|no me estas ayudando|sigues sin (ayudarme|responder))/;
const PIDE_PRUEBA = /^(seguro que )?(si )?(estas|esta) aprendiendo|^(demuestrame|pruebame|prueba de) que aprend|^como se que aprend|^de verdad aprend|^me estas mintiendo|^estas mintiendo|^en serio aprend/;

function explicarPasoAPaso(cual) {
  const tema = (cual || ultimoTema || '').trim();
  if (!tema) {
    burbuja('Falta el tema exacto (por ejemplo "nmap"). Con él explico en pasos, con el comando y qué hace cada parte.', 'ia');
    return true;
  }
  const busca = q => pares.find(p => p.q === q);
  const def = busca(`que es ${tema}`) || busca(tema);
  const uso = busca(`para que sirve ${tema}`) || busca(`para que se usa ${tema}`);
  const como = busca(`como usar ${tema}`) || busca(`como se usa ${tema}`) || busca(`como se hace ${tema}`);
  const eje = busca(`ejemplo de ${tema}`) || busca(`otro ejemplo de ${tema}`);
  const lineas = [];
  const anadir = (titulo, p) => {
    if (p && p.a && !lineas.some(l => l.includes(p.a))) lineas.push(`${titulo}: ${p.a}`);
  };
  const repetido = tema === ultimoExplicado;
  if (!repetido) {
    anadir('Qué es', def);
    anadir('Para qué sirve', uso);
  }
  anadir(repetido ? 'Cómo empezar' : 'Cómo se hace', como);
  anadir('Ejemplo', eje);
  if (eje) {
    const resto = limpiar(eje.a).split(/\n/).map(l => l.trim()).filter(Boolean);
    const otro = pares.find(p => {
      if (!p.q.startsWith('ejemplo de ') || p === eje) return false;
      const her = limpiar(p.q.slice('ejemplo de '.length));
      if (!her || her === limpiar(tema)) return false;
      return resto.some(l => new RegExp('^(?:sudo\\s+)?' + her.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+(?:--?\\w|\\d)', 'i').test(l));
    });
    if (otro) anadir('Comando concreto', otro);
  }
  if (!lineas.length) {
    burbuja(`De ${tema} todavía no tengo pasos guardados. Escribe el comando o la explicación tal como la usas y la guardo.`, 'ia');
    return true;
  }
  ultimoTema = tema;
  ultimoExplicado = tema;
  if (eje) ultimaDicha = eje.a;
  burbuja((repetido ? 'Sin repetir la teoría:\n\n'
    : 'Paso a paso:\n\n') +
    lineas.map((l, i) => `${i + 1}. ${l}`).join('\n\n'), 'ia');
  return true;
}

const CHARLA = {
  estado: ['Bien. ¿Y tú?', 'Aquí, aprendiendo. ¿Cómo estás?'],
  identidad: ['Soy una red neuronal escrita en JavaScript.', 'No soy una persona: soy la red que estás construyendo.'],
  capacidad: ['Hablo de Kali, Nmap, Python, redes y seguridad, sumo y recuerdo lo que me enseñes.', 'Puedes preguntar qué es algo, para qué sirve, cómo se usa, o pedir un ejemplo.'],
  afirmacion: ['¿Qué más quieres saber?', 'Sigo aquí.', '¿Seguimos?'],
  negacion: ['Está bien.', 'Lo dejamos.'],
  confusion: ['No te entendí. ¿Lo preguntas de otra forma?'],
  mas: []
};
delete CHARLA.mas;
const variar1 = lista => lista[Math.floor(Math.random() * lista.length)];

const BUSCA = {
  ejemplo: { vale: /por ejemplo|ejemplo|\$ /, no: t => `No tengo un ejemplo de ${t}. Escribe uno y lo guardo.` },
  utilidad: { vale: /sirve|se usa|se utiliza|permite|disenad|para (analisis|realizar|tareas|identificar|descubrir|escanear|hacer|crear|guardar)/, no: t => `No tengo para qué sirve ${t}. Escríbelo y lo guardo, o pídeme que lo busque en internet.` },
  como: { vale: /se usa|usar|utilizar|instal|ejecut|comando|sintaxis/, no: t => `No tengo cómo se usa ${t}. Escríbelo o pasa un ejemplo y lo guardo.` }
};

function responderPeticion(mensaje) {
  if (!oido) return false;
  const limpio = limpiar(mensaje);
  const exacta = pares.find(p => p.q === limpio);
  if (exacta) {
    const tema = limpio.split(' ').filter(p => !DE_PEDIR.has(p) && !MODIFICADORES.has(p)
      && !/^(quien|eres|llamas|haces|sientes|creo|te|como|bien)$/.test(p));
    if (tema.length && tema.length <= 2) {
      ultimoTema = tema.join(' ');
      ultimoPide = Object.keys(INICIOS).find(k => limpio.startsWith(INICIOS[k] + ' ')) || '';
      ultimaDicha = exacta.a;
      contadas.add(exacta.a);
    }
    return false;
  }
  if (!mensaje.includes('?') && leerHecho(mensaje) && !DE_PEDIR.has(limpio.split(' ')[0])) return false;

  const sinCodigo = limpiar(sinCodigoPegado(mensaje));
  const dicho = sinMuletillas(sinCodigo) || sinCodigo || sinMuletillas(limpio) || limpio;
  const r = entender(oido, dicho);
  if (ultimoTema && !r.tema.length && /^(y )?(que es|que es eso|eso que es|que significa|y eso)$/.test(dicho)) {
    r.pide = 'definicion';
    r.seguridad = 1;
  }
  const vocab = vocabulario();
  const CORTESIA_PEDIR = new Set(['darias', 'daria', 'podrias', 'podria', 'puedes', 'puede',
    'quisiera', 'quiero', 'gustaria', 'favor', 'porfavor', 'darme', 'dar', 'das', 'ensename', 'muestrame']);
  const conocidas = r.tema
    .filter(p => !CORTESIA_PEDIR.has(p))
    .map(p => (vocab.has(p) ? p : corregirDedo(p, vocab)))
    .filter(p => vocab.has(p));
  if (r.pide === 'otro' || r.seguridad < 0.55 || (pendiente && CHARLA[r.pide] && r.pide !== 'estado' && r.pide !== 'identidad' && r.pide !== 'capacidad')) {
    if (conocidas.length === 1 && r.tema.length === 1) ultimoTema = conocidas[0];
    return false;
  }
  if (CHARLA[r.pide] && !conocidas.length) {
    if (pendiente && ['afirmacion', 'negacion', 'confusion'].includes(r.pide)) return false;
    if (r.pide === 'confusion' && ultimaDicha) {
      burbuja(`Te lo repito: ${ultimaDicha}`, 'ia');
      return true;
    }
    burbuja(variar1(CHARLA[r.pide]), 'ia');
    return true;
  }
  if (r.pide === 'mas') {
    const GENERALES = new Set(['completa', 'completo', 'informacion', 'detalle', 'detalles', 'mas', 'todo', 'general']);
    const propias = conocidas.filter(p => !GENERALES.has(p));
    const tema = propias.join(' ') || ultimoTema;
    if (!tema) { burbuja('¿Sobre qué quieres que te cuente más?', 'ia'); return true; }
    const otra = [tema, `para que sirve ${tema}`, `como usar ${tema}`, `ejemplo de ${tema}`]
      .map(q => pares.find(p => p.q === q)).find(p => p && !contadas.has(p.a));
    if (otra) { contadas.add(otra.a); ultimaDicha = otra.a; }
    burbuja(otra ? otra.a
      : `Ya te di lo que tengo guardado de ${tema}. Si quieres, dime "explícame paso a paso" y te lo ordeno, o enséñame un dato nuevo y lo añado.`, 'ia');
    return true;
  }

  const cortesia = { saludo: 'hola', gracias: 'gracias', despedida: 'adios' }[r.pide];
  if (cortesia) {
    const p = pares.find(x => x.q === cortesia);
    if (!p || r.tema.length > 1) return false;
    burbuja(p.a, 'ia');
    return true;
  }
  const soloCortesia = r.tema.length > 0 && r.tema.every(p => CORTESIA_PEDIR.has(p));
  const sigueHilo = !r.tema.length && ultimoTema
    && ['como', 'ejemplo', 'otro', 'mas', 'definicion', 'utilidad'].includes(r.pide);
  if (r.tema.length && !soloCortesia && !sigueHilo && (!conocidas.length || conocidas.length > 3)) return false;

  const tema = conocidas.join(' ') || ultimoTema;
  if (!tema) {
    burbuja('¿De qué tema? Por ejemplo: "dame un ejemplo de nmap".', 'ia');
    return true;
  }
  ultimoTema = tema;
  ultimoPide = r.pide;

  const inicio = INICIOS[r.pide];
  const ensenada = pares.find(p => p.q === `${inicio} ${tema}`) || (r.pide === 'definicion' && pares.find(p => p.q === tema));
  if (ensenada) {
    if (r.pide === 'ejemplo' && contadas.has(ensenada.a)) {
      const otra = pares.find(p => p.q === `otro ejemplo de ${tema}` && !contadas.has(p.a));
      if (otra) {
        contadas.add(otra.a);
        ultimaDicha = otra.a;
        burbuja(otra.a, 'ia');
        return true;
      }
      if (ejemploDeDocumentos(tema, 'otro')) return true;
      contadas.add(ensenada.a);
      ultimaDicha = ensenada.a;
      burbuja(ensenada.a + `\n\n(Es el único ejemplo de ${tema}. Escribe otro y lo guardo.)`, 'ia');
      return true;
    }
    contadas.add(ensenada.a);
    ultimaDicha = ensenada.a;
    burbuja(ensenada.a, 'ia');
    return true;
  }
  const cursos = deCurso();
  let deCursoMejor = null, notaCurso = 0;
  for (const p of pares) {
    if (!cursos.has(p.q)) continue;
    const n = parecidoPregunta(limpio, p.q);
    if (n > notaCurso) { notaCurso = n; deCursoMejor = p; }
  }
  if (deCursoMejor && notaCurso >= 0.9) {
    contadas.add(deCursoMejor.a);
    ultimaDicha = deCursoMejor.a;
    burbuja(deCursoMejor.a, 'ia');
    return true;
  }
  if (r.pide === 'ejemplo' && ejemploDeDocumentos(tema, 'otro')) return true;
  if (r.pide === 'definicion') {
    return revisarMemoria(`que es ${tema}`) || recordar(`que es ${tema}`);
  }

  const palabras = claves(tema);
  const regla = BUSCA[r.pide];
  if (!regla) return false;
  const deLecciones = pares.flatMap(p => partirEnFrases([{ nombre: p.q, texto: p.a }])
    .map(f => ({ ...f, deRespuesta: true, palabras: new Set([...claves(p.q), ...f.palabras]) })));
  const halladas = deLecciones.concat(frasesLeidas.filter(f => !f.nombre.startsWith('carpeta ') && esFraseLimpia(f.frase)))
    .filter(f => palabras.every(p => f.palabras.has(p)) && regla.vale.test(limpiar(f.frase) + (f.frase.includes('$ ') ? ' $ ' : '')))
    .sort((a, b) => (b.deRespuesta ? 1 : 0) - (a.deRespuesta ? 1 : 0)
      || limpiar(a.frase).indexOf(palabras[0]) - limpiar(b.frase).indexOf(palabras[0]) || a.frase.length - b.frase.length);
  if (!halladas.length) return false;
  burbuja(halladas[0].frase, 'ia');
  return true;
}

let detenerCadena = false;
const CADENA = 'internet palabras aprendidas';
let encadenando = false;

const NO_APRENDER = new Set(('de la el los las un una unos unas que se su sus al del lo le les y o u a en por para con sin ' +
  'es son era eran fue fueron ser estar esta estan estoy estamos somos soy ha han hay haber hace hacen hizo hecho ' +
  'tiene tienen tener puede pueden poder debe deben deber como cuando donde quien quienes cual cuales ' +
  'este esta esto estos estas ese esa eso esos esas aquel aquella aquellos aquellas mismo misma mismos mismas ' +
  'otro otra otros otras todo toda todos todas mucho mucha muchos muchas poco poca pocos pocas ' +
  'mas menos muy tan tanto tanta tantos tantas ya aun tambien tampoco ademas incluso solo solamente ' +
  'entre desde hasta hacia bajo sobre tras mediante segun mientras aunque pero sino porque pues entonces ' +
  'mi mis tu tus su sus nuestro nuestra nuestros nuestras me te nos os lo la los las le les ' +
  'yo tu el ella nosotros nosotras vosotros ellos ellas usted ustedes').split(' '));

async function palabrasAprendidas() {
  const mapa = new Map();
  try {
    const libro = (await (await fetch('/libros')).json()).find(l => l.nombre === CADENA + '.txt');
    for (const m of libro ? libro.texto.matchAll(/^La palabra "(.+?)" significa: .+$/gm) : []) mapa.set(m[1], m[0].trim());
  } catch {}
  return mapa;
}

async function encadenar(texto) {
  if (encadenando || !puedeGuardar) return;
  encadenando = true;
  detenerCadena = false;
  const separar = t => (t.toLowerCase().match(/\p{L}{3,}/gu) || [])
    .filter(p => !COMUNES.has(p) && !NO_APRENDER.has(p));
  let aprendidas = 0, lote = [];
  const guardarLote = async () => {
    if (!lote.length) return;
    await fetch('/libro', { method: 'POST', body: `${CADENA}\n${lote.join('\n')}` });
    lote = [];
  };
  const nota = burbuja('Aprendiendo las palabras de la definición…', 'nota');
  try {
    const vistas = new Set((await palabrasAprendidas()).keys());
    const cola = separar(texto);
    let fallos = 0;
    while (cola.length && aprendidas < sinTope(AJUSTES.cadena) && !detenerCadena) {
      const palabra = cola.shift();
      if (vistas.has(palabra)) continue;
      let pagina;
      try {
        pagina = ((await pedirWiki('es.wiktionary.org', { prop: 'extracts', explaintext: '1', redirects: '1', titles: palabra })).pages || [])[0];
      } catch (error) {
        if (++fallos > 6) throw error;
        nota.textContent = `Wikipedia pide esperar. Llevo ${aprendidas} de ${AJUSTES.cadena || 'sin límite'}; sigo en un momento…`;
        cola.unshift(palabra);
        await pausa(30000);
        continue;
      }
      fallos = 0;
      vistas.add(palabra);
      await pausa(1500);
      const sentidos = pagina && pagina.extract ? leerSentidos(pagina.extract) : [];
      if (!sentidos.length) continue;
      const significado = sentidos.map((s, i) => `${i + 1}. ${s.significado}`).join(' ').replace(/\s+/g, ' ');
      lote.push(`La palabra "${palabra}" significa: ${significado}`);
      cola.push(...separar(significado));
      aprendidas++;
      nota.textContent = `Aprendiendo palabras: ${aprendidas} de ${AJUSTES.cadena || 'sin límite'} ("${palabra}")`;
      if (lote.length >= 10) await guardarLote();
    }
  } catch {
    nota.textContent = 'Se cortó la conexión mientras aprendía palabras.';
  } finally {
    try { await guardarLote(); } catch {}
    encadenando = false;
  }
  if (aprendidas) {
    nota.textContent = `Aprendí ${aprendidas} palabra(s) nueva(s) de internet.`;
    anotar(`Aprendí ${aprendidas} palabras encadenadas de internet.`);
    leerLibros();
  } else nota.textContent = 'No había palabras nuevas que aprender.';
}

let aprendiendoTemas = false;
let detenerTemas = false;

async function aprenderTemas(texto) {
  if (!puedeGuardar) return burbuja('Sin memoria no puedo guardar lo que aprenda. Abre iniciar.bat.', 'nota');
  if (aprendiendoTemas) return burbuja('Ya estoy aprendiendo una lista. Espera o pulsa "Detener".', 'nota');
  const temas = [...new Set(String(texto).split(/\r?\n|,|;/)
    .map(t => t.trim().replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} _-]/gu, ''))
    .filter(t => t.length >= 2))].slice(0, 40);
  if (!temas.length) return burbuja('Escribe al menos un tema (uno por línea).', 'nota');
  aprendiendoTemas = true;
  detenerTemas = false;
  const nota = burbuja(`Voy a aprender ${temas.length} tema(s) de internet…`, 'nota');
  let nuevos = 0, fallos = 0;
  try {
    const guardados = new Set((await (await fetch('/libros')).json()).map(l => l.nombre));
    for (const [i, tema] of temas.entries()) {
      if (detenerTemas) break;
      const nombre = ('internet ' + tema).slice(0, 60);
      if (guardados.has(nombre + '.txt')) {
        nota.textContent = `(${i + 1}/${temas.length}) "${tema}": ya lo sabía.`;
        continue;
      }
      nota.textContent = `(${i + 1}/${temas.length}) Buscando "${tema}"…`;
      try {
        const hallado = await consultarInternet(tema, tema, false);
        if (!hallado) {
          fallos++;
          nota.textContent = `(${i + 1}/${temas.length}) No encontré "${tema}".`;
          continue;
        }
        await fetch('/libro', { method: 'POST', body: `${nombre}\n${hallado.respuesta}\nFuente: ${hallado.fuente}` });
        guardados.add(nombre + '.txt');
        nuevos++;
        anotar(`Aprendí de internet "${tema}".`);
      } catch { fallos++; }
      await pausa(1300);
    }
  } catch { /* sin conexion */ }
  finally {
    aprendiendoTemas = false;
    await leerLibros();
    guardar();
  }
  nota.textContent = `Aprendí ${nuevos} tema(s) de ${temas.length}` + (fallos ? `; ${fallos} no los encontré.` : '.');
  if (nuevos) burbuja(`Prueba a preguntar: "qué es ${temas[0]}".`, 'ia');
}

let aprendiendoPalabras = false;

async function aprenderPalabras(cuantas) {
  if (!puedeGuardar) return burbuja('Sin memoria no puedo guardar lo que aprenda.', 'nota');
  if (aprendiendoPalabras) return burbuja('Ya estoy aprendiendo palabras. Espera un momento.', 'nota');
  const limite = Math.max(1, Math.min(50, Math.floor(Number(cuantas) || 10)));
  const ya = await palabrasAprendidas();
  const candidatas = (modelo ? modelo.palabras : [...vocabulario().keys()])
    .filter(p => p.length >= 4 && /^[a-z]+$/.test(p) && !COMUNES.has(p) && !NO_APRENDER.has(p) && !ya.has(p))
    .slice(0, limite);
  if (!candidatas.length) return burbuja('Ya tengo todas las palabras de tus documentos; carga más o pídeme un tema nuevo.', 'nota');
  aprendiendoPalabras = true;
  const nota = burbuja(`Voy a aprender ${candidatas.length} palabra(s) nuevas…`, 'nota');
  let lote = [], aprendidas = 0;
  const guardarLote = async () => {
    if (!lote.length) return;
    await fetch('/libro', { method: 'POST', body: `${CADENA}\n${lote.join('\n')}` });
    lote = [];
  };
  try {
    for (const [i, palabra] of candidatas.entries()) {
      nota.textContent = `(${i + 1}/${candidatas.length}) Buscando "${palabra}"…`;
      try {
        const pagina = ((await pedirWiki('es.wiktionary.org', { prop: 'extracts', explaintext: '1', redirects: '1', titles: palabra })).pages || [])[0];
        const sentidos = pagina && pagina.extract ? leerSentidos(pagina.extract) : [];
        if (sentidos.length) {
          const significado = sentidos.map((s, k) => `${k + 1}. ${s.significado}`).join(' ').replace(/\s+/g, ' ');
          lote.push(`La palabra "${palabra}" significa: ${significado}`);
          aprendidas++;
        }
      } catch { /* se salta esa palabra */ }
      if (lote.length >= 5) await guardarLote();
      await pausa(1200);
    }
  } finally {
    try { await guardarLote(); } catch {}
    aprendiendoPalabras = false;
    await leerLibros();
    guardar();
  }
  nota.textContent = `Aprendí ${aprendidas} palabra(s) nueva(s) de internet.`;
  if (aprendidas) anotar(`Aprendí ${aprendidas} palabras nuevas de internet.`);
}

function mostrarDeducciones() {
  const lista = descubrimientos(hechos.filter(h => !hechoDudoso(h))).filter(d => !hechoDudoso(d));
  if (!lista.length) return burbuja('Escribe dos datos encadenados y muestro lo que deduzco, por ejemplo: "Toby es un perro" y "los perros tienen patas".', 'ia');
  const tope = Math.max(4, AJUSTES.ampliar || 12);
  const muestra = lista.slice(0, tope);
  burbuja('Deducido sin que se dijera:\n\n• ' + muestra.map(decirHecho).join('\n• ')
    + (lista.length > muestra.length ? `\n\n(Y ${lista.length - muestra.length} más.)` : ''), 'ia');
  verGrafo('ideas');
}

function responderPorQue(frase) {
  const exp = explicar(hechos.filter(h => !hechoDudoso(h)), frase);
  if (!exp) return false;
  camino = exp.porque;
  burbuja(`Porque ${unir(exp.porque.map(decirHecho))}.`, 'ia');
  verGrafo('ideas');
  return true;
}

async function responderPreguntaSuelta(mensaje) {
  const limpio = limpiar(mensaje);
  if (!/\?|^(que|quien|quienes|cual|cuales|donde|cuando|como|cuanto|cuanta|cuantos|cuantas|por que)\b/.test(limpio)) return false;
  const tema = limpio
    .replace(/^(?:por que|que|quienes|quien|cuales|cual|donde|cuando|como|cuantos|cuantas|cuanto|cuanta)\b\s*/, '')
    .replace(/^(?:(?:es|son|fue|era|esta|estan|queda|se llama|significa|tiene|tienen)\s+)+/, '')
    .replace(/^(?:(?:el|la|los|las)\s+)/, '')
    .replace(/\?+$/g, '').replace(/\s+/g, ' ').trim();
  if (tema.length < 5 || !tema.includes(' ')) return false;
  const pideNumero = /\bcuant[oa]s?\b/.test(limpio);
  let d = null;
  try { d = await resumenDuckDuckGo(tema); } catch {}
  if (!d) {
    try { d = await resumenWikipedia(tema, /^por que\b/.test(limpio) || pideNumero, pideNumero); } catch {}
  }
  if (!d) return false;
  burbuja(`${d.respuesta}\n\n(Fuente: ${new URL(d.fuente).hostname})`, 'ia');
  ultimaDicha = d.respuesta;
  ultimoTema = tema;
  return true;
}

const noHalladas = new Set();
async function buscarFuera(tema, escrito, porPalabra) {
  if (noHalladas.has(tema)) return false;
  const nombre = `internet ${tema}`;
  ocupada = true;
  try {
    let guardado = null;
    try { guardado = (await (await fetch('/libros')).json()).find(l => l.nombre === nombre + '.txt'); } catch {}
    if (guardado) {
      const texto = guardado.texto.split(/\r?\nFuente: /)[0].trim();
      burbuja(texto + '\n\n(Lo busqué antes en internet.)', 'ia');
      estudiarLeido([{ nombre, texto }], false);
      return true;
    }
    const yaPalabra = porPalabra && (await palabrasAprendidas()).get(escrito);
    if (yaPalabra) {
      burbuja(yaPalabra + '\n\n(Lo aprendí antes en internet.)', 'ia');
      return true;
    }
    burbuja(`Buscando "${escrito}" en internet…`, 'nota');
    let hallado;
    try { hallado = await consultarInternet(tema, escrito, porPalabra); }
    catch { burbuja('La conexión a internet falló; lo intento otra vez cuando quieras.', 'nota'); return false; }
    if (!hallado) { noHalladas.add(tema); burbuja(`No encontré "${escrito}" en Wikipedia, Wikcionario ni la web abierta. Puedes escribir la respuesta para guardarla.`, 'nota'); return false; }
    if (hallado.esPdf) {
      const nombrePdf = `pdf internet ${tema}`;
      burbuja(`Encontré un PDF sobre "${escrito}" (${hallado.paginas} página(s)). Leyéndolo…`, 'nota');
      if (puedeGuardar) {
        try { await fetch('/libro', { method: 'POST', body: `${nombrePdf}\n${hallado.respuesta}\nFuente: ${hallado.fuente}` }); } catch {}
      } else {
        documentosSesion.push({ nombre: nombrePdf, texto: hallado.respuesta });
      }
      await leerLibros();
      estudiarLeido([{ nombre: nombrePdf, texto: hallado.respuesta }], false);
      const resumenCorto = componer(frasesLeidas.filter(f => f.nombre === nombrePdf), claves(tema))
        || resumenSeguro(hallado.respuesta, 900);
      burbuja(`${resumenCorto}\n\n(Fuente: ${new URL(hallado.fuente).hostname}. PDF leído completo; puedes preguntar más sobre el tema.)`, 'ia');
      ultimaDicha = resumenCorto;
      anotar(`Encontré y leí un PDF sobre "${escrito}" y lo guardé.`);
      return true;
    }
    burbuja(`${hallado.respuesta}\n\n(Fuente: ${new URL(hallado.fuente).hostname})`, 'ia');
    ultimaDicha = hallado.respuesta;
    if (puedeGuardar) {
      try {
        await fetch('/libro', { method: 'POST', body: `${nombre}\n${hallado.respuesta}\nFuente: ${hallado.fuente}` });
        anotar(`Busqué en internet "${escrito}" y lo guardé.`);
      } catch {}
      encadenar(hallado.respuesta.replace(/^"[^\n]*":?\n/, ''));
      estudiarLeido([{ nombre, texto: hallado.respuesta }], false);
    }
    return true;
  } finally {
    ocupada = false;
    leerLibros();
  }
}

async function consultar(mensaje) {
  const limpio = limpiar(mensaje);
  const dicho = sinMuletillas(limpio) || limpio;
  let q = preguntaDeInternet(dicho);
  if (!(q && q.tipo === 'buscar') && pares.some(p => p.q === limpio)) return false;
  const sola = !q && !dicho.includes(' ') && dicho.length >= 4 && /^[a-z]+$/.test(dicho)
    && !DE_PEDIR.has(dicho) && !pares.some(p => parecido(dicho, p.q) >= 0.65);
  if (sola) q = { tema: dicho, tipo: 'palabra', siempre: false };
  if (!q) return false;
  if (!q.siempre) {
    if (pares.some(p => p.q === q.tema || p.q === `que es ${q.tema}`)) return false;
    if (revisarMemoria(`que es ${q.tema}`)) { ultimoTema = q.tema; return true; }
  }
  const palabras = mensaje.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').split(' ').filter(Boolean);
  const escrito = q.tema.split(' ').map(t => palabras.find(p => limpiar(p) === t) || t).join(' ');
  const porPalabra = sola || q.tipo === 'palabra' || q.tipo === 'significado';
  const bien = await buscarFuera(q.tema, escrito, porPalabra);
  if (bien) ultimoTema = q.tema;
  return bien;
}

function datoDeTema(tema) {
  const t = limpiar(tema || '');
  if (!t) return null;
  const directas = [t, `que es ${t}`, `para que sirve ${t}`, `como usar ${t}`, `ejemplo de ${t}`];
  for (const q of directas) {
    const p = pares.find(p => p.q === q);
    if (p) return { texto: sinLimites(p.a), origen: p.q };
  }
  let mejor = null, puntos = 0;
  const buscadas = claves(t);
  for (const p of pares) {
    if (!claves(p.q).some(k => buscadas.includes(k))) continue;
    const n = parecidoPregunta(t, p.q);
    if (n > puntos) { mejor = p; puntos = n; }
  }
  if (mejor && puntos >= 0.45) return { texto: sinLimites(mejor.a), origen: mejor.q };
  const f = typeof buscarEnDocumentos === 'function' ? buscarEnDocumentos(frasesLeidas, t)[0] : null;
  return f ? { texto: f.frase, origen: f.nombre } : null;
}

function resumenSeguro(texto, max = 420) {
  if (!texto) return '';
  const limpio = sinLimites(texto).replace(/\s+/g, ' ').trim();
  return limpio.length > max ? limpio.slice(0, max).replace(/\s+\S*$/, '') + '…' : limpio;
}

async function responderOperacion(mensaje) {
  const completo = limpiar(mensaje);
  if (pares.some(p => p.q === completo)) return false;

  const dictado = completo.match(/^(?:aprende|aprender|recuerda|guarda)(?: que)? (.+?) (?:es|significa|:)\s+(.+)$/);
  if (dictado) {
    const tema = dictado[1].trim(), respuesta = dictado[2].trim();
    aprenderLeccion(tema, respuesta);
    ultimoTema = tema;
    burbuja(`Aprendido y guardado: ${tema} → ${respuesta}`, 'ia');
    return true;
  }

  const reglas = [
    { op: 'responder', re: /^(?:responde|contesta)(?:\s+(?:a\s+)?(.*))?$/ },
    { op: 'analizar', re: /^(?:analiza|analizar|analizame|analisa|haz(?:me)? un analisis de)(?:\s+(.*))?$/ },
    { op: 'pensar', re: /^(?:piensa|pensar|piensalo|razona|razonar)(?:\s+(?:sobre|de|en)\s+(.*))?$/ },
    { op: 'pensar', re: /^(?:aplica|aplicar)(?: la)? logica(?:\s+(?:(?:al|a|sobre|de)\s+)?(.*))?$/ },
    { op: 'contextualizar', re: /^(?:contextualiza|contextualizar|pon en contexto|ubica en contexto)(?:\s+(.*))?$/ },
    { op: 'buscar', re: /^(?:busca|buscar|buscame|consulta|investiga|investigame)(?:\s+(.*))?$/ },
    { op: 'revisar', re: /^(?:revisa|revisar|revisame|comprueba|verifica|chequea)(?:\s+(.*))?$/ },
    { op: 'crear', re: /^(?:crea|crear|creame|genera|generar|generame|escribe|escribeme)(?:\s+(?:un |una |el |la )?(.*))?$/ }
  ];
  const regla = reglas.find(r => r.re.test(completo));
  if (!regla) return false;
  const m = completo.match(regla.re);
  let tema = (m[1] || '').trim();
  if (!tema) tema = ultimoTema || (regla.op === 'revisar' ? '' : 'crud');
  if (tema) ultimoTema = tema;

  const d = datoDeTema(tema);
  const base = resumenSeguro(d ? d.texto : ultimaDicha, 420);
  const origen = d ? d.origen : 'lo que veníamos hablando';
  const asunto = tema || 'esto';

  if (regla.op === 'buscar') {
    const force = /internet|web|wikipedia|duckduckgo/.test(completo);
    if (d && !force) { burbuja(d.texto, 'ia'); return true; }
    if (await consultar(mensaje)) return true;
    burbuja(`No tengo "${asunto}" guardado. Escribe la respuesta y la guardo.`, 'ia');
    pendiente = asunto;
    return true;
  }

  if (regla.op === 'responder' && d) { burbuja(d.texto, 'ia'); return true; }

  if (regla.op === 'analizar') {
    const partes = claves(asunto + ' ' + base).slice(0, 7);
    burbuja(`${asunto}: ${base || 'todavía no hay nada guardado'}.\nRelacionado: ${partes.length ? partes.join(', ') : 'sin términos relacionados'}.\n\n(Fuente: ${origen}.)`, 'ia');
    return true;
  }

  if (regla.op === 'pensar') {
    const cercanas = (modelo && asunto) ? parecidas(modelo, claves(asunto)[0] || asunto, 5).map(x => x.p) : [];
    burbuja(`${asunto}: ${base || 'todavía no hay nada guardado'}.\nRelacionado: ${cercanas.length ? cercanas.join(', ') : (claves(base).slice(0, 5).join(', ') || 'sin términos relacionados')}.\n\n(Tema actual: ${asunto}.)`, 'ia');
    return true;
  }

  if (regla.op === 'contextualizar') {
    const contexto = resumenSeguro(ultimaDicha, 220) || 'el tema que estábamos viendo';
    burbuja(`Venimos de ${ultimoTema || 'este tema'}: ${contexto}.${base ? '\n' + base : ''}\n\n(Fuente: ${origen}.)`, 'ia');
    return true;
  }

  if (regla.op === 'revisar') {
    const original = resumenSeguro(d ? d.texto : ultimaDicha, 520);
    const corregido = revisarLoQueDigo(original);
    burbuja(`Antes: "${original || 'sin texto'}"\n${corregido !== original ? 'Se corrigió algo.' : 'Sin cambios.'}\nAhora: ${resumenSeguro(corregido, 520)}`, 'ia');
    return true;
  }

  if (regla.op === 'crear') {
    if (d && /<\?php|<!DOCTYPE|<html|<script|\bCREATE TABLE\b|\bdef\s+\w+\(|function\s+\w+\(|app\.(?:get|post|put|delete)\(/.test(d.texto)) {
      burbuja(d.texto, 'ia');
      return true;
    }
    burbuja(`Pasos para armar ${asunto}: 1) qué debe hacer al terminar; 2) qué datos necesita y de dónde salen; 3) las acciones en orden; 4) qué entrega y en qué formato; 5) pruebas con un caso normal, uno vacío y uno que falle.\n\nBase: ${base || 'no hay un ejemplo guardado todavía'}.\n\n(Fuente: ${origen}.)`, 'ia');
    return true;
  }

  return false;
}

async function conversar(mensaje) {
  burbuja(mensaje, 'tu');
  preguntaActual = mensaje;
  temaActual = ultimoTema;
  const limpioOriginal = limpiar(mensaje);
  const corregido = corregirDedo(limpioOriginal, vocabulario());
  if (corregido !== limpioOriginal) {
    const antes = limpioOriginal.split(' '), despues = corregido.split(' ');
    const cambios = antes.map((p, i) => [p, despues[i]]).filter(([a, b]) => a !== b && b);
    if (cambios.length) burbuja(`(Entendí ${cambios.map(([a, b]) => `"${a}" como "${b}"`).join(', ')}. Si no es así, dime la palabra tal cual.)`, 'nota');
    mensaje = corregido;
    preguntaActual = corregido;
  }
  const limpio = limpiar(mensaje);

  if (/^(?:reentrenela|reentrenemela|reentrenarla|reentrename|reentrena|reentrenar|entrenela|entrename|entrena|entrenar|reentrena todo|reentrenar todo|entrena todo|entrenar todo|vuelve a entrenar)\b/.test(limpio)) {
    pendiente = null;
    reentrenarTodo();
    return;
  }

  if (revisarSuma(mensaje)) {
    pendiente = null;
    return;
  }

  if (responderCuenta(mensaje)) {
    pendiente = null;
    return;
  }

  const rel = limpiar(mensaje).match(/^(?:con que (?:se )?relacionas?|que relacionas con) (.+)$/);
  if (rel) {
    const palabra = claves(rel[1])[0];
    const unidas = (mapaActual().vecinos.get(palabra) || []).slice(0, 8).map(v => v.p);
    pendiente = null;
    burbuja(unidas.length ? `Relaciono "${palabra}" con: ${unidas.join(', ')}.` : `Puedo conectar "${palabra}" si me dices con qué se relaciona.`, 'ia');
    resaltada = palabra;
    verGrafo('mapa');
    return;
  }

  if (PIDE_PRUEBA.test(limpio)) {
    pendiente = null;
    pruebaDeAprendizaje();
    return;
  }

  if (QUEJA.test(limpio) && limpio.split(' ').length <= 14) {
    pendiente = null;
    explicarPasoAPaso(ultimoTema);
    return;
  }

  if (/^(?:puedes\s+)?ayudame(?:\s+por favor)?$/.test(limpio)) {
    pendiente = null;
    ampliarTema(ultimoTema || 'crud');
    return;
  }

  if (/^(y )?como( (lo|eso|esto|aqui|hago|hace|se usa|se hace|se use|uso|utilizo))?$|^explicamelo$|^explicame eso$|^no se como (hacerlo|se hace)$/.test(limpio)) {
    pendiente = null;
    explicarPasoAPaso(ultimoTema);
    return;
  }

  if (oido) {
    const dichoConf = sinMuletillas(limpio) || limpio;
    const rConf = entender(oido, dichoConf);
    if (rConf.pide === 'confirmacion' && rConf.seguridad >= 0.55) {
      pendiente = null;
      if (ultimaDicha) {
        burbuja(`Sí, de verdad${ultimoTema ? ' sobre ' + ultimoTema : ''}: ${resumenSeguro(ultimaDicha, 200)}`, 'ia');
      } else {
        burbuja('Sí, en serio. ¿Qué parte quieres que te confirme?', 'ia');
      }
      return;
    }
  }

  if (seguirHilo(mensaje)) {
    pendiente = null;
    return;
  }

  if (await responderOperacion(mensaje)) return;

  const porQue = limpio.match(/^por que (.+)$/);
  if (porQue && responderPorQue(porQue[1])) {
    pendiente = null;
    return;
  }

  if (/^(?:que (?:has )?deducid|que deduces|que has aprendido sola|tus deducciones|cuales son tus deducciones)/.test(limpio)) {
    pendiente = null;
    mostrarDeducciones();
    return;
  }

  if (await consultar(mensaje)) {
    pendiente = null;
    return;
  }

  if (/^que (?:puede|pueden|sabe|saben) /.test(limpio) && usarRazon(mensaje)) {
    pendiente = null;
    return;
  }

  if (!limpio.startsWith('que palabras') && !limpio.startsWith('con que') && responderPeticion(mensaje)) {
    pendiente = null;
    return;
  }

  if (!pares.some(p => p.q === limpio) && usarRazon(mensaje)) {
    pendiente = null;
    return;
  }

  const pide = limpiar(mensaje).match(/^(?:que|cuales) (?:palabras )?(?:se )?(?:parecen|parece|son parecidas) (?:a|con) (?:la palabra )?(\S+)$/);
  if (pide) {
    pendiente = null;
    const lista = modelo ? parecidas(modelo, pide[1], 8) : [];
    if (!lista.length) return burbuja(modelo ? `Puedo buscar más sobre "${pide[1]}" para conectarla mejor.` : 'Sigo leyendo; pregúntame otra vez en un momento.', 'ia');
    burbuja(`Por cómo se usan y se escriben, "${pide[1]}" se parece a: ${lista.map(x => x.p).join(', ')}.`, 'ia');
    palabraVista = pide[1];
    verGrafo('palabras');
    return;
  }

  if (!pendiente && revisarMemoria(mensaje)) return;

  const esFrase = limpio.includes(' ') || limpio === 'no' || limpio === 'cancelar';
  if (pendiente && esFrase && !mensaje.includes('?') && limpio !== limpiar(pendiente) && !pares.some(p => p.q === limpio)) {
    if (limpio === 'no' || limpio === 'cancelar') {
      pendiente = null;
      burbuja('Está bien, lo dejamos.', 'ia');
    } else {
      aprenderLeccion(pendiente, mensaje);
    }
    return;
  }
  pendiente = null;

  const sinRelleno = sinMuletillas(limpio) || limpio;
  const entendido = pares.some(p => p.q === limpio) ? limpio : corregirDedo(sinRelleno, vocabulario());

  let mejor = null, puntos = 0;
  const extraidas = deLibro();
  const cursos = deCurso();
  for (const p of pares) {
    const n = parecidoPregunta(entendido, p.q);
    if (extraidas.has(p.q) && p.q !== entendido && !(cursos.has(p.q) && n >= 0.86)) continue;
    if (n > puntos) { mejor = p; puntos = n; }
  }
  if (!limpio || puntos < (entendido.includes(' ') ? 0.75 : 0.65)) {
    if (!limpio) {
      if (mensaje.includes('?') || mensaje.includes('¿')) {
        return burbuja(ultimoTema
          ? `¿Duda sobre ${ultimoTema}? Indica qué parte, o escribe "explícame paso a paso" para el orden completo.`
          : '¿Qué quieres saber? Escribe la pregunta completa.', 'ia');
      }
      return burbuja('Escríbeme con letras o números.', 'ia');
    }
    if (recordar(entendido)) {
      pendiente = null;
      return;
    }
    const esPregunta = /\?|^(que|quien|quienes|cual|cuales|donde|cuando|como|cuanto|cuanta|cuantos|cuantas|por que)\b/.test(entendido);
    if (esPregunta && await responderPreguntaSuelta(mensaje)) return;
    const conocidas = vocabulario();
    const raras = entendido.split(' ').filter(p => p.length >= 4 && /^[a-z]+$/.test(p) && !conocidas.has(p) && !DE_PEDIR.has(p));
    if (raras.length === 1 && await buscarFuera(raras[0], raras[0], true)) { ultimoTema = raras[0]; return; }
    if (raras.length > 1 && await buscarFuera(raras.join(' '), raras.join(' '), false)) { ultimoTema = raras.join(' '); return; }
    if (!esPregunta && await responderPreguntaSuelta(mensaje)) return;
    if (esPregunta) {
      const temaCompleto = claves(entendido).join(' ');
      if (temaCompleto && await buscarFuera(temaCompleto, entendido, false)) { ultimoTema = temaCompleto; return; }
    }
    burbuja('No tengo esa respuesta. Escríbela con tus palabras (dos o más) y la guardo.', 'ia');
    pendiente = mensaje;
    return;
  }

  if (puntos < 0.95 && entendido !== mejor.q && !entendido.includes(' ')) {
    burbuja(`(No tengo "${entendido}" tal cual; esto es lo que sé de "${mejor.q.replace(/^que es (?:un|una|el|la)?\s*/, '')}", que es muy parecida. Si no es eso, dime la palabra tal cual y la aprendo.)`, 'nota');
  }

  ultimaDicha = mejor.a;
  {
    const texto = (mejor.q + ' ' + mejor.a.slice(0, 200)).toLowerCase();
    const candidatos = ['crud', ...Object.keys(RUTAS)];
    const elegido = candidatos.find(t => new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(texto));
    if (elegido && (!ultimoTema || MODIFICADORES.has(ultimoTema) || ultimoTema.includes(' '))) ultimoTema = elegido;
  }
  const costoVerificar = (mejor.a.length + 8) * red.b1.length;
  const pareceCodigo = /<\?php|<!DOCTYPE|<html|<script|\bCREATE TABLE\b|\bSELECT\b|\bINSERT INTO\b|\bdef\s+\w+\(|\bfunction\s+\w+\(|app\.(?:get|post|put|delete)\(/.test(mejor.a)
    || mejor.a.length > 800 || costoVerificar > 400000;
  if (pareceCodigo || generar(red, mejor.q, mejor.a.length + 8) !== mejor.a) {
    burbuja(mejor.a, 'ia');
    return;
  }

  ocupada = true;
  verGrafo('red');
  const globo = burbuja('', 'ia');
  const mio = turno;
  vista = { q: codificar(mejor.q), escrito: '' };
  while (vista.escrito.length < topeRespuesta() && mio === turno) {
    dibujar();
    const letra = siguienteLetra(red, vista.q, vista.escrito);
    if (letra === FIN) break;
    vista.escrito += letra;
    globo.textContent = textoVisible(vista.escrito);
    $('chat').scrollTop = $('chat').scrollHeight;
    await pausa(15);
  }
  globo.innerHTML = resaltarCodigo(revisarLoQueDigo(textoVisible(vista.escrito)));
  ocupada = false;
}

$('formulario').onsubmit = e => {
  e.preventDefault();
  const mensaje = $('mensaje').value.trim();
  if (!mensaje || !red || ocupada) return;
  $('mensaje').value = '';
  conversar(mensaje);
};

const MAX_DOCUMENTO = Infinity;
let deImagen = false;
let delPdf = false;
let notaPdf = null;
function avisoPdf(texto) {
  if (!notaPdf || !notaPdf.isConnected) notaPdf = burbuja(texto, 'nota');
  else notaPdf.textContent = texto;
}

async function leerVarios(archivos) {
  const leidos = [];
  for (const [i, archivo] of archivos.entries()) {
    burbuja(`Leyendo ${i + 1} de ${archivos.length}: ${archivo.name}`, 'nota');
    try {
      const esPdf = /\.pdf$/i.test(archivo.name);
      const esFoto = archivo.type.startsWith('image/');
      const completo = esPdf ? (await textoDePdf(new Uint8Array(await archivo.arrayBuffer()))).texto
        : esFoto ? await textoDeImagen(archivo, avisoPdf) : await archivo.text();
      const texto = completo.slice(0, MAX_DOCUMENTO).trim();
      if (!texto || esPdfCrudo(texto)) throw new Error('no tiene texto que pueda leer.');
      const nombre = ((esPdf ? 'pdf ' : esFoto ? 'imagen ' : '') + archivo.name.replace(/\.(txt|pdf|png|jpe?g|gif|bmp|webp)$/i, ''))
        .replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60);
      if (documentosSesion.some(l => l.nombre === nombre && l.texto === texto)) {
        burbuja(`${archivo.name}: ya lo tenía (de esta sesión).`, 'nota');
        continue;
      }
      documentosSesion.push({ nombre, texto });
      leidos.push({ nombre, texto });
    } catch (error) {
      burbuja(`No pude leer ${archivo.name}: ${error.message}`, 'nota');
    }
  }
  burbuja(`Leí ${leidos.length} de ${archivos.length} archivos. No guardo una copia de ellos: solo lo que aprendo.`, 'nota');
  if (!leidos.length) return;
  anotar(`Leí ${leidos.length} documentos: ${leidos.map(l => l.nombre).join(', ')}.`);
  avisarPalabras = true;
  await leerLibros();
  estudiarLeido(leidos);
  verGrafo('palabras');
}

$('docArchivo').onchange = async e => {
  if (e.target.files.length > 1) {
    await leerVarios([...e.target.files]);
    e.target.value = '';
    return;
  }
  const archivo = e.target.files[0];
  if (!archivo) return;
  const esPdf = /\.pdf$/i.test(archivo.name);
  const esFoto = archivo.type.startsWith('image/');
  let texto;
  try {
    if (esFoto) {
      texto = await textoDeImagen(archivo, avisoPdf);
      burbuja('Leí la imagen. Revisa el texto, corrige lo que esté mal y pulsa "Que lo lea".', 'nota');
    } else if (esPdf) {
      burbuja(`Leyendo ${archivo.name}…`, 'nota');
      const pdf = await textoDePdf(new Uint8Array(await archivo.arrayBuffer()));
      texto = pdf.texto.slice(0, MAX_DOCUMENTO);
      burbuja(`Saqué el texto de ${pdf.paginas} página(s)${pdf.texto.length > MAX_DOCUMENTO ? ' (era muy largo: tomé el principio)' : ''}. Revísalo y pulsa "Que lo lea".`, 'nota');
    } else texto = await archivo.text();
  } catch (error) {
    e.target.value = '';
    return burbuja(`No pude leer el archivo: ${error.message}`, 'nota');
  }
  delPdf = esPdf;
  deImagen = esFoto;
  $('docTexto').value = texto;
  if (!$('docNombre').value) $('docNombre').value = archivo.name.replace(/\.(txt|pdf|png|jpe?g|gif|bmp|webp)$/i, '');
};

$('docLeer').onclick = async () => {
  const texto = $('docTexto').value.trim();
  if (!texto) return burbuja('Primero pega un texto o elige un archivo.', 'nota');
  if (esPdfCrudo(texto)) return burbuja('Eso es el PDF por dentro, no su texto. Ábrelo, pulsa Ctrl+A y Ctrl+C, y pega aquí.', 'nota');
  const nombre = (delPdf ? 'pdf ' : deImagen ? 'imagen ' : '') + ($('docNombre').value.trim() || 'documento');
  documentosSesion.push({ nombre, texto });
  $('docTexto').value = $('docNombre').value = $('docArchivo').value = '';
  delPdf = deImagen = false;
  const cuantas = partirEnFrases([{ nombre, texto }]).length;
  anotar(`Leí el documento "${nombre}" (${cuantas} frases).`);
  burbuja(`Leí "${nombre}": ${cuantas} frases. No guardo una copia; solo lo que aprenda de él. Pregúntame sobre él.`, 'nota');
  avisarPalabras = true;
  await leerLibros();
  estudiarLeido([{ nombre, texto }]);
  verGrafo('palabras');
};

const DEFINICION = /^((?:(?:un|una|el|la|los|las) )?[\p{L}\p{N} -]{3,40}?) (es|son|sirve para|sirven para) .{8,}/iu;
const NO_SIRVE = /^(esto|este|esta|eso|ese|esa|se|ella|ellos|su|sus|no|si|que|como|cuando|donde|pero|y|tambien|además|ademas|lo)( |$)/;

function sacarLecciones(textos) {
  const nuevas = new Map();
  for (const f of partirEnFrases(textos)) {
    const frase = f.frase.replace(/^[#>*\-\d.)\s]+/, '');
    const m = frase.length <= 220 && frase.match(DEFINICION);
    if (!m || /Ã|Â|\uFFFD/.test(frase)) continue;
    const sujeto = limpiar(m[1]);
    if (!sujeto || NO_SIRVE.test(sujeto) || sujeto.split(' ').length > 4) continue;
    const q = limpiar((m[2].toLowerCase().startsWith('sirve') ? 'para que sirve ' : 'que es ') + sujeto);
    if (!pares.some(p => p.q === q) && !nuevas.has(q)) nuevas.set(q, frase);
  }
  return [...nuevas].map(([q, a]) => ({ q, a }));
}

function estudiarLeido(textos) {
  const todas = sacarLecciones(textos);
  let letras = pares.reduce((total, p) => total + p.a.length, 0);
  const lecciones = todas.slice(0, sinTope(AJUSTES.lecciones)).filter(l => {
    if (letras + l.a.length > sinTope(AJUSTES.letras)) return false;
    letras += l.a.length;
    return true;
  });
  if (!lecciones.length) {
    burbuja(todas.length ? 'Mi red ya está llena: no estudia más, pero sí puedo buscar en lo que leí.' : 'No encontré frases del tipo "X es..." para que mi red las estudie.', 'nota');
    return;
  }
  aprendido = aprendido.concat(lecciones);
  pares = juntarPares();
  burbuja(`Mi red va a estudiar ${lecciones.length} definiciones (encontré ${todas.length}). Pregúntame: ${lecciones.slice(0, 3).map(l => l.q).join(' · ')}`, 'nota');
  anotar(`Me puse a estudiar: ${lecciones.map(l => l.q).join(', ')}.`);
  verGrafo('red');
  entrenar();
  guardar();
}

const DE_TEXTO = /\.(txt|md|csv|json|log|html?|css|js|ts|py|php|java|c|cpp|h|cs|sql|xml|ya?ml|ini|ps1|bat|sh)$/i;
const PROHIBIDO = /(^|\/)(\.|node_modules\/|vendor\/)|(password|contrase|secret|credential|token|clave|\.env|id_rsa)/i;

async function leerCarpeta(archivos) {
  const rutaDe = a => a.webkitRelativePath || a.name;
  const utiles = archivos.filter(a => DE_TEXTO.test(a.name) && !PROHIBIDO.test(rutaDe(a)) && a.size > 0 && a.size <= 200000);
  const elegidos = [];
  let total = 0;
  for (const a of utiles) {
    if (elegidos.length >= 200 || total + a.size > 2000000) break;
    elegidos.push(a);
    total += a.size;
  }
  const omitidos = archivos.length - elegidos.length;
  if (!elegidos.length) return burbuja('No encontré archivos de texto que pueda leer ahí (PDF y Word no).', 'nota');
  if (!confirm(`Voy a leer ${elegidos.length} archivos (${Math.round(total / 1000)} KB). No guardo una copia de ellos en el disco: solo lo que aprenda, y solo mientras dure esta sesión.\nOmito ${omitidos}. ¿Sigo?`)) return;

  let leidos = 0, repetidos = 0, fallos = 0;
  const paraEstudiar = [];
  for (const a of elegidos) {
    let texto = await a.text();
    if (/\.html?$/i.test(a.name)) {
      const doc = new DOMParser().parseFromString(texto.replace(/<\/(h\d|p|div|li|tr|td)>|<br\s*\/?>/gi, '$&\n'), 'text/html');
      doc.querySelectorAll('script, style').forEach(x => x.remove());
      texto = doc.body.textContent;
    }
    texto = texto.trim();
    if (esPdfCrudo(texto)) { fallos++; continue; }
    const nombre = ('carpeta ' + rutaDe(a).replace(/[\/\\.]/g, ' ')).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60);
    if (!texto || documentosSesion.some(l => l.nombre === nombre && l.texto === texto)) { repetidos++; continue; }
    documentosSesion.push({ nombre, texto });
    leidos++;
    if (/\.(txt|md|html?)$/i.test(a.name)) paraEstudiar.push({ nombre, texto });
    if (leidos % 20 === 0) estado(`Leyendo ${leidos}/${elegidos.length}`, 'amarillo');
  }
  estado('Lista para conversar', 'verde');
  anotar(`Leí una carpeta: ${leidos} archivos nuevos.`);
  burbuja(`Leí ${leidos} archivos. Ya conocidos o vacíos: ${repetidos}. Con error: ${fallos}. No leídos: ${omitidos}. No guardé copias de ellos.`, 'nota');
  await leerLibros();
  if (paraEstudiar.length) estudiarLeido(paraEstudiar);
}

$('docCarpeta').onchange = async e => {
  await leerCarpeta([...e.target.files]);
  e.target.value = '';
};

$('docProcesar').onclick = async () => {
  if (!puedeGuardar) return burbuja('Sin memoria no puedo guardar lo que aprenda.', 'nota');
  $('docProcesar').disabled = true;
  burbuja('Procesando tus documentos…', 'nota');
  await pausa(50);
  try {
    const libros = (await (await fetch('/libros')).json()).filter(l => !esPdfCrudo(l.texto))
      .map(l => ({ ...l, texto: arreglarTexto(l.texto) }))
      .concat(documentosSesion);

    const definiciones = sacarLecciones(libros)
      .filter(l => /^\p{Lu}/u.test(l.a) && esFraseLimpia(l.a));
    aprendido = aprendido.concat(definiciones.map(l => ({ ...l, d: true })));
    pares = juntarPares();

    let datos = 0;
    for (const { texto } of libros) {
      for (const frase of unirLineas(texto).split(/[.!\n]+/)) {
        const limpia = frase.trim();
        if (!/^\p{Lu}/u.test(limpia) || limpia.split(/\s+/).length > 10) continue;
        const hecho = leerHecho(limpia);
        if (hecho && hecho.r === 'clase' && !/^\d/.test(hecho.s) && !yaSabe(hecho) && !hechoDudoso(hecho)) {
          hechos.push(hecho);
          datos++;
        }
      }
    }

    huellaLibros = '';
    await leerLibros();
    guardar();
    anotar(`Procesé ${libros.length} documentos: ${definiciones.length} definiciones y ${datos} datos.`);
    burbuja(`Procesé ${libros.length} documentos. Aprendí ${definiciones.length} definiciones nuevas y ${datos} datos.`
      + (definiciones.length ? ` Pregúntame: ${definiciones.slice(0, 3).map(l => l.q).join(' · ')}` : ''), 'ia');
    contadores();
    dibujar();
  } catch (error) {
    burbuja(`No pude procesar: ${error.message}`, 'nota');
  }
  $('docProcesar').disabled = false;
};

$('docAprenderTemas').onclick = () => aprenderTemas($('docTemas').value);
$('docPararTemas').onclick = () => {
  detenerTemas = true;
  burbuja(aprendiendoTemas ? 'Deteniendo la lista; guardo lo que ya aprendí.' : 'No hay ninguna lista en marcha.', 'nota');
};
$('docCuriosidad').onclick = () => aprenderPalabras($('docCuantas').value);

$('ensenar').onsubmit = e => {
  e.preventDefault();
  aprenderLeccion($('pregunta').value, $('respuesta').value);
};

const color = (v, a) => v >= 0 ? `rgba(56,189,248,${a})` : `rgba(251,113,133,${a})`;
const ver = c => c === FIN ? 'fin' : c === ' ' ? '␣' : c;

function ajustar(c) {
  const e = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * e) || c.height !== Math.round(h * e)) {
    c.width = Math.round(w * e);
    c.height = Math.round(h * e);
  }
  c.getContext('2d').setTransform(e, 0, 0, e, 0, 0);
  return [w, h];
}

const columna = (n, x, alto) =>
  Array.from({ length: n }, (_, i) => ({ x, y: 26 + (i + 0.5) * (alto - 32) / n }));

function conexiones(pesos, valores, desde, hasta) {
  const todas = [];
  pesos.forEach((fila, j) => fila.forEach((w, i) => todas.push([w * valores[i], i, j])));
  todas.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
  const max = Math.abs(todas[0][0]) || 1;
  for (const [v, i, j] of todas.slice(0, 220)) {
    g.strokeStyle = color(v, 0.08 + 0.6 * Math.abs(v) / max);
    g.beginPath();
    g.moveTo(desde[i].x, desde[i].y);
    const medio = (desde[i].x + hasta[j].x) / 2;
    g.bezierCurveTo(medio, desde[i].y, medio, hasta[j].y, hasta[j].x, hasta[j].y);
    g.stroke();
  }
}

function neurona(pos, valor, radio) {
  g.beginPath();
  g.arc(pos.x, pos.y, radio, 0, 7);
  g.fillStyle = '#0f172a';
  g.fill();
  g.fillStyle = color(valor, Math.min(1, Math.abs(valor)));
  g.fill();
  g.strokeStyle = colorTema('--borde-hover');
  g.stroke();
}

function dibujarIdeas(w, h) {
  nodos = [];
  const todo = hechos.concat(temasDe(frasesLeidas, verTodo ? Infinity : 12));
  g.font = '13px system-ui, sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  if (!todo.length) {
    g.fillStyle = colorTema('--suave');
    g.fillText('Todavía no hay hechos. Escribe en el chat: Toby es un perro', w / 2, h / 2);
    g.textAlign = 'left';
    return;
  }
  const nivel = new Map();
  for (const f of todo) { nivel.set(f.s, 0); nivel.set(f.o, 0); }
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    for (const f of todo) nivel.set(f.o, Math.min(6, Math.max(nivel.get(f.o), nivel.get(f.s) + 1)));
  }
  const niveles = Math.max(...nivel.values()) + 1;
  const pos = new Map();
  const alto = Math.max(h, 34 * Math.max(...Array.from({ length: niveles }, (_, n) => [...nivel.values()].filter(v => v === n).length)));
  for (let n = 0; n < niveles; n++) {
    const grupo = [...nivel.keys()].filter(k => nivel.get(k) === n);
    grupo.forEach((k, i) => pos.set(k, {
      x: 70 + (w - 140) * n / Math.max(1, niveles - 1),
      y: alto * (i + 1) / (grupo.length + 1) + (n % 2 ? 14 : -14)
    }));
  }

  const linea = (f, deducido) => {
    const a = pos.get(f.s), b = pos.get(f.o);
    if (!a || !b) return;
    const leido = f.r === 'habla de';
    const medio = (a.x + b.x) / 2, sube = deducido ? -46 : 0;
    g.strokeStyle = deducido ? '#fbbf24' : leido ? 'rgba(139,92,246,.45)' : '#38bdf8';
    g.lineWidth = leido ? 1.2 : 2;
    g.setLineDash(deducido ? [6, 5] : []);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.bezierCurveTo(medio, a.y + sube, medio, b.y + sube, b.x, b.y);
    g.stroke();
    g.setLineDash([]);
    if (!deducido && !leido) {
      g.fillStyle = colorTema('--suave');
      g.fillText(f.r === 'clase' ? 'es un' : f.r, medio, (a.y + b.y) / 2 - 10);
    }
  };
  descubrimientos(hechos).forEach(f => linea(f, true));
  todo.forEach(f => linea(f, false));

  camino.forEach((f, i) => {
    const a = pos.get(f.s), b = pos.get(f.o);
    if (!a || !b) return;
    const medio = (a.x + b.x) / 2;
    g.strokeStyle = '#34d399';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.bezierCurveTo(medio, a.y, medio, b.y, b.x, b.y);
    g.stroke();
    g.fillStyle = '#34d399';
    g.fillText(`paso ${i + 1}`, medio, (a.y + b.y) / 2 + 16);
  });

  const documentos = new Set(todo.filter(f => f.r === 'habla de').map(f => f.s));
  for (const [nombre, p] of pos) {
    const corto = nombre.length > 24 ? nombre.slice(0, 23) + '…' : nombre;
    const ancho = g.measureText(corto).width + 26;
    const x = Math.max(ancho / 2 + 4, Math.min(w - ancho / 2 - 4, p.x));
    g.beginPath();
    g.roundRect(x - ancho / 2, p.y - 14, ancho, 28, 14);
    g.fillStyle = documentos.has(nombre) ? '#4c2fa6' : '#14213f';
    g.fill();
    g.strokeStyle = documentos.has(nombre) ? '#a78bfa' : '#38bdf8';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = '#fff';
    g.fillText(corto, x, p.y + 1);
  }
  g.textAlign = 'left';
}

let camara = { x: 0, y: 0, z: 1 };

function dibujar() {
  if (modo === 'red' && red && !camaraManual) encajarRed();
  const [w, h] = ajustar(lienzo);
  g.clearRect(0, 0, w, h);
  g.translate(camara.x, camara.y);
  g.scale(camara.z, camara.z);
  if (modo === 'ideas') return dibujarIdeas(w, h);
  if (modo === 'sumas') return dibujarSumas(w, h);
  if (modo === 'mapa') return dibujarMapa(w, h);
  if (modo === 'palabras') return dibujarPalabras(w, h);
  if (modo === 'deducir') return dibujarDeducir(w, h);
  const ctx = aContexto(red, vista.escrito);
  const r = adelante(red, vista.q, ctx, vista.escrito.length);
  const A = columna(r.x.length, 70, h);
  const nB = r.h.length;
  const cajaH = { x0: w * 0.3, x1: w * 0.7, y0: 26, y1: h - 6 };
  const cols = Math.max(1, Math.round(Math.sqrt(nB * (cajaH.x1 - cajaH.x0) / (cajaH.y1 - cajaH.y0))));
  const filasB = Math.ceil(nB / cols);
  const celdaX = (cajaH.x1 - cajaH.x0) / cols;
  const celdaY = (cajaH.y1 - cajaH.y0) / filasB;
  const B = Array.from({ length: nB }, (_, j) => ({
    x: cajaH.x0 + (j % cols + 0.5) * celdaX,
    y: cajaH.y0 + (Math.floor(j / cols) + 0.5) * celdaY
  }));
  const radioB = Math.max(0.8, Math.min(7, Math.min(celdaX, celdaY) / 2.4));
  const C = columna(r.p.length, w - 70, Math.max(h, r.p.length * 14));
  const radio = n => Math.max(2, Math.min(7, (h - 32) / n / 2.4));

  const sobre = v => v / camara.z;
  const letra = Math.max(8, Math.min(16, sobre(11)));

  g.lineWidth = Math.min(1, sobre(1));
  const LIMITE_LINEAS = 400;
  let idxLineas;
  if (nB <= LIMITE_LINEAS) {
    idxLineas = B.map((_, j) => j);
  } else {
    const nuevas = Array.from({ length: nB - nuevasDesde }, (_, k) => nuevasDesde + k).slice(0, LIMITE_LINEAS);
    const resto = r.h.map((v, j) => [j, Math.abs(v)]).filter(([j]) => j < nuevasDesde)
      .sort((a, b) => b[1] - a[1]).slice(0, LIMITE_LINEAS - nuevas.length).map(x => x[0]);
    idxLineas = nuevas.concat(resto);
  }
  const Blineas = idxLineas.map(idx => B[idx]);
  conexiones(idxLineas.map(idx => red.W1[idx]), r.x, A, Blineas);
  conexiones(red.W2.map(fila => idxLineas.map(idx => fila[idx])), idxLineas.map(idx => r.h[idx]), Blineas, C);

  nodos = [];
  const poner = (pos, valor, n, info) => { neurona(pos, valor, radio(Math.min(n, r.x.length))); nodos.push({ ...pos, info }); };
  A.forEach((n, i) => poner(n, r.x[i], A.length, i >= CASILLAS + CONTEXTO * DIM
    ? `Posición en la respuesta: ${r.x[i].toFixed(3)}`
    : i < CASILLAS
    ? `Pregunta, casilla ${i + 1}: ${r.x[i].toFixed(3)}`
    : `Letra escrita "${ver(red.letras[ctx[Math.floor((i - CASILLAS) / DIM)]])}": ${r.x[i].toFixed(3)}`));
  B.forEach((n, j) => { neurona(n, r.h[j], radioB); nodos.push({ ...n, info: `Neurona oculta ${j + 1} de ${nB}: ${r.h[j].toFixed(3)}` }); });
  g.strokeStyle = '#facc15';
  g.lineWidth = Math.min(1.5, sobre(1.5));
  B.slice(nuevasDesde).forEach(n => {
    g.beginPath();
    g.arc(n.x, n.y, radioB + sobre(1.5), 0, 7);
    g.stroke();
  });
  C.forEach((n, k) => poner(n, r.p[k], C.length, `Probabilidad de "${ver(red.letras[k])}": ${(r.p[k] * 100).toFixed(1)}%`));

  const mayor = r.p.indexOf(Math.max(...r.p));
  g.font = `${letra}px Consolas, monospace`;
  g.textBaseline = 'middle';
  const pasoFilas = (Math.max(h, C.length * 14) - 32) / C.length * camara.z;
  C.forEach((n, k) => {
    if (pasoFilas < letra * 1.25 && k !== mayor) return;
    g.fillStyle = k === mayor ? '#fff' : colorTema('--suave');
    g.fillText(ver(red.letras[k]), n.x + 12, n.y);
  });
  g.fillStyle = colorTema('--suave');
  g.textAlign = 'center';
  g.font = `${Math.max(letra, 10)}px Consolas, monospace`;
  g.fillText('ENTRADAS', A[0].x, 10);
  g.fillText(`CAPA OCULTA (${nB} neuronas)`, w / 2, 10);
  g.fillText('SIGUIENTE LETRA', C[0].x - 10, 10);
  g.textAlign = 'left';
  g.fillText('pregunta', 6, A[CASILLAS / 2].y);
  g.fillText('escrito', 6, A[CASILLAS + Math.floor(CONTEXTO * DIM / 2)].y);
}

function graficaError() {
  const c = $('curva');
  const [w, h] = ajustar(c);
  const k = c.getContext('2d');
  k.clearRect(0, 0, w, h);
  if (errores.length < 2) return;
  const max = Math.max(...errores);
  k.strokeStyle = '#38bdf8';
  k.lineWidth = 2;
  k.beginPath();
  errores.forEach((v, i) => k.lineTo(i / (errores.length - 1) * w, h - 2 - v / max * (h - 4)));
  k.stroke();
}

function enDibujo(e) {
  const r = lienzo.getBoundingClientRect();
  return { x: (e.clientX - r.left - camara.x) / camara.z, y: (e.clientY - r.top - camara.y) / camara.z };
}
let camaraManual = false;
let arrastre = null;
lienzo.onwheel = e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  const p = enDibujo(e);
  const z = Math.min(8, Math.max(0.15, camara.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  camara = { z, x: camara.x + p.x * (camara.z - z), y: camara.y + p.y * (camara.z - z) };
  camaraManual = true;
  dibujar();
};
lienzo.onmousedown = e => { arrastre = { x: e.clientX - camara.x, y: e.clientY - camara.y }; };
window.onmouseup = () => { arrastre = null; };
lienzo.ondblclick = () => { irAlCentro(); };

lienzo.onmousemove = e => {
  if (arrastre) {
    camara.x = e.clientX - arrastre.x;
    camara.y = e.clientY - arrastre.y;
    camaraManual = true;
    return dibujar();
  }
  const m = enDibujo(e);
  if (modo === 'mapa') {
    const n = nodos.find(n => Math.hypot(n.x - m.x, n.y - m.y) < 18);
    const nueva = n ? n.palabra : null;
    if (nueva === resaltada) return;
    resaltada = nueva;
    if (nueva) $('detalle').textContent = `"${nueva}" va con: ${(mapa.vecinos.get(nueva) || []).slice(0, 8).map(v => v.p).join(', ') || 'nada todavía'}`;
    return dibujar();
  }
  if (modo === 'sumas') {
    const c = nodos.find(n => Math.hypot(n.x - m.x, n.y - m.y) < 10);
    if (c) $('detalle').textContent = `Para ${c.a} + ${c.b} responde ${adivinarSuma(sumas, c.a, c.b).resultado}`;
    return;
  }
  if (modo !== 'red') return;
  const n = nodos.find(n => Math.hypot(n.x - m.x, n.y - m.y) < 6);
  $('detalle').textContent = n ? n.info : 'Pasa el mouse sobre una neurona para ver su número.';
};

window.onresize = () => { dibujar(); graficaError(); };

async function arrancar() {
  let recuerdo = {};
  try {
    const r = await fetch('/memoria');
    if (!r.ok) throw new Error();
    recuerdo = await r.json();
    puedeGuardar = true;
    $('memoria').textContent = 'Memoria permanente activa: se guarda sola.';
  } catch {
    $('memoria').textContent = 'SIN MEMORIA: cierra esto y ábrela con C:\\IA\\iniciar.bat';
    burbuja('Así no puedo guardar nada. Ábreme con iniciar.bat', 'nota');
  }
  Object.assign(AJUSTES, recuerdo.ajustes);
  if (typeof pintarAjustes === 'function') pintarAjustes();
  aprendido = recuerdo.aprendido || [];
  setTimeout(() => { oido = abrirOido(recuerdo.oido) || entrenarIntencion(); }, 50);
  if (recuerdo.lectora) {
    modeloGuardado = recuerdo.lectora;
    modelo = desempaquetar(modeloGuardado);
  }
  for (const p of aprendido) if (p.d) p.a = arreglarTexto(p.a);
  deductoras = recuerdo.deductoras || {};
  setTimeout(estudiarDeducir, 200);
  fotos = recuerdo.fotos || [];
  setTimeout(entrenarOjo, 100);
  hechos = recuerdo.hechos || [];
  codigoAprendido = recuerdo.codigoAprendido || [];
  aprendizaje = { ...aprendizaje, ...(recuerdo.aprendizaje || {}) };
  experiencias = recuerdo.experiencias || [];
  red = recuerdo.red ? desempaquetarRed(recuerdo.red) : null;
  if (red && red.W1[0].length !== ENTRADAS) red = null;
  sumas = recuerdo.sumas || crearSumadora();
  estudiarSolo();
  pares = juntarPares();
  if (typeof pintarAuto === 'function') pintarAuto();
  if (!pares.length) return estado('datos.js no tiene ejemplos', 'amarillo');

  if (red && recuerdo.firma === firma() && redSana(muestraControl(estudiables()))) {
    burbuja(`Recuerdo ${pares.length} respuestas y ${hechos.length} hechos.`, 'nota');
    terminar('Lista para conversar', 'verde');
  } else {
    burbuja('Estoy aprendiendo. Cuando diga "Lista", escríbeme.', 'nota');
    entrenar();
  }
  leerLibros();
  setInterval(leerLibros, 60000);
}

const DIRECCION = 'http://localhost:8766/';

async function abrirConMemoria() {
  try {
    await fetch(DIRECCION, { mode: 'no-cors' });
    location.replace(DIRECCION);
  } catch {
    document.body.innerHTML = '<div class="aviso"><h1>Falta encender la memoria</h1>' +
      '<p>Haz doble clic en <b>C:\\IA\\iniciar.bat</b> y deja abierta la ventana negra.</p>' +
      '<p>Así todo lo que aprenda se guarda solo.</p></div>';
    setTimeout(() => location.reload(), 3000);
  }
}

if (location.protocol === 'file:') abrirConMemoria();
else arrancar();
