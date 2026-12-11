
const AUTO_LOTE = 10;
const AUTO_REPASO = 6;
const AUTO_EXAMEN = 6;
const AUTO_PASOS = 2500;
const AUTO_MAX_RESP = 120;
const AUTO_CADA = 90000;

function pasosDelCiclo() {
  return Math.max(150, Math.min(AUTO_PASOS, Math.round(5000000 / Math.max(1, red.b1.length))));
}

let autoCorriendo = false;
let autoTimer = null;
let ultimaIA = null;
let guardadoAuto = null;

function esRespuestaUtil(a) {
  if (typeof a !== 'string') return false;
  const t = a.trim();
  if (t.length < 25 || t.length > 1200) return false;
  if (/^(¿|\?)/.test(t)) return false;
  if (/^(enséñame|enseniame|no sé|no lo sé|escríbeme|no di ninguna|tienes razón|no te pido|vamos a la práctica|esto es lo más cercano|perdona|no tengo|falta el tema|sin repetir|paso a paso:|ya mostré|tema actual|no te entendí)/i.test(t)) return false;
  if (/(dime qué parte|pídeme|escríbeme|enséñame|todavía no tengo|aún no tengo|indica qué parte|escribe uno y lo guardo|escribe otro y lo guardo|escríbelo y lo guardo|escribe la respuesta y la guardo|escríbela con tus palabras)/i.test(t)) return false;
  return true;
}

function esPreguntaUtil(q) {
  const t = limpiar(q);
  if (!t || t.length < 3 || t.length > 180) return false;
  if (/^(hola|buenas|buenos|hey|gracias|adios|hasta|si|no|ok|okey|vale|perfecto|bien|mal|correcto|exacto|genial|otro|otra|mas|dame|ponme|hazme|muestrame|explicame|como lo hago|que haces|quien eres)\b/.test(t)) return false;
  if (typeof QUEJA !== 'undefined' && QUEJA.test(t)) return false;
  if (typeof PIDE_PRUEBA !== 'undefined' && PIDE_PRUEBA.test(t)) return false;
  if (!palabrasClave(t).length) return false;
  return true;
}

function valeComoLeccion(q, a) {
  if (!esPreguntaUtil(q) || !esRespuestaUtil(a)) return false;
  const clavesQ = palabrasClave(q);
  const textoA = limpiar(a);
  return clavesQ.some(k => textoA.includes(raizPalabra(k)));
}

function parQueRespondio(pregunta, respuesta) {
  const q = limpiar(pregunta);
  const candidatos = pares.filter(p => p.a === respuesta);
  if (!candidatos.length) return q;
  return candidatos
    .map(p => ({ q: p.q, n: parecidoPregunta(q, p.q) }))
    .sort((a, b) => b.n - a.n)[0].q;
}

function anotarExperiencia(tipo, q, a) {
  if (typeof experiencias === 'undefined') return;
  experiencias.push({ t: Date.now(), tipo, q: String(q || '').slice(0, 140), a: String(a || '').slice(0, 240) });
  if (experiencias.length > 200) experiencias = experiencias.slice(-200);
}

function programarGuardado() {
  if (guardadoAuto) return;
  guardadoAuto = setTimeout(() => {
    guardadoAuto = null;
    if (typeof guardar === 'function') guardar();
  }, 2500);
}

function registrarTurno(mensaje, respuesta) {
  const forma = sinMuletillas(limpiar(mensaje)) || limpiar(mensaje);
  if (!esPreguntaUtil(forma)) {
    ultimaIA = null;
    return;
  }
  const qGuardada = parQueRespondio(mensaje, respuesta);
  ultimaIA = { pregunta: mensaje, respuesta, qGuardada, t: Date.now() };
  if (!pares.some(p => p.q === forma) && valeComoLeccion(forma, respuesta)) {
    aprendido.push({ q: forma, a: respuesta, d: true, auto: true });
    pares = juntarPares();
    aprendizaje.nuevosAlias = (aprendizaje.nuevosAlias || 0) + 1;
    anotarExperiencia('alias', mensaje, respuesta);
    if (respuesta.length <= AUTO_MAX_RESP) autoAprenderNueva(forma, respuesta);
    programarGuardado();
    if (aprendizaje.nuevosAlias % 5 === 0) {
      burbuja(`Aprendí ${aprendizaje.nuevosAlias} formas nuevas de preguntar lo mismo.`, 'nota');
    }
    pintarAuto();
  }
}

const AUTO_NEGATIVO = /^(no|nop|nel|mal|incorrecto|equivocado|error|estas mal|está mal|eso no|no es eso|no era eso|para nada)[\s!.]*$/;
const AUTO_POSITIVO = /^(si|sip|sí|correcto|exacto|eso es|asi es|así es|perfecto|bien|muy bien|gracias|genial)[\s!.]*$/;
const AUTO_CORRECCION = [
  /^\s*no\b[,\s]+(?:es|era|ser[ií]a|sera|deber[ií]a ser)\s+(.+)$/i,
  /^\s*(?:la respuesta correcta es|lo correcto es|deber[ií]a ser|en realidad es)\s+(.+)$/i
];

function clasificarValoracion(mensaje) {
  if (typeof pendiente !== 'undefined' && pendiente) return null;
  if (!ultimaIA || Date.now() - ultimaIA.t > 10 * 60 * 1000) return null;
  const dicho = sinMuletillas(limpiar(mensaje)) || limpiar(mensaje);
  if (!dicho || dicho.includes('?')) return null;
  if (/^no se\b|^no sé\b|^no entiendo\b/.test(dicho)) return null;

  const correccion = AUTO_CORRECCION.map(r => mensaje.match(r)).find(Boolean);
  if (correccion) {
    const buena = correccion[1].trim();
    if (buena.length > 2 && !/[?¿]$/.test(buena)) return { tipo: 'correccion', buena };
  }
  if (AUTO_NEGATIVO.test(dicho) && esPreguntaUtil(ultimaIA.pregunta)) return { tipo: 'rechazo' };
  if (AUTO_POSITIVO.test(dicho)) return { tipo: 'positivo' };
  return null;
}

function aplicarValoracion(v) {
  const previa = ultimaIA;
  if (!previa) return;
  const clave = previa.qGuardada || limpiar(previa.pregunta);
  const guardado = aprendido.find(p => p.q === clave);

  if (v.tipo === 'correccion') {
    aprenderLeccion(clave, v.buena);
    const forma = sinMuletillas(limpiar(previa.pregunta)) || limpiar(previa.pregunta);
    if (forma && forma !== clave && !pares.some(p => p.q === forma)) {
      aprendido.push({ q: forma, a: v.buena, u: true });
      pares = juntarPares();
    }
    aprendizaje.correcciones = (aprendizaje.correcciones || 0) + 1;
    anotarExperiencia('correccion', previa.pregunta, v.buena);
    burbuja(`Corregido. Ahora, si me preguntas eso, respondo: ${v.buena}`, 'ia');
    programarGuardado();
    pintarAuto();
  } else if (v.tipo === 'rechazo') {
    if (guardado) guardado.fallos = (guardado.fallos || 0) + 1;
    aprendizaje.rechazos = (aprendizaje.rechazos || 0) + 1;
    anotarExperiencia('rechazo', previa.pregunta, previa.respuesta);
    burbuja('¿Cuál es la respuesta correcta? Escríbela y la guardo.', 'ia');
    pendiente = clave;
    programarGuardado();
    pintarAuto();
  } else if (v.tipo === 'positivo') {
    if (guardado) guardado.ok = (guardado.ok || 0) + 1;
    aprendizaje.aciertos = (aprendizaje.aciertos || 0) + 1;
    const forma = sinMuletillas(limpiar(previa.pregunta)) || limpiar(previa.pregunta);
    if (forma && esPreguntaUtil(forma) && esRespuestaUtil(previa.respuesta) && !pares.some(p => p.q === forma)) {
      aprendido.push({ q: forma, a: previa.respuesta, d: true, auto: true });
      pares = juntarPares();
      aprendizaje.nuevosAlias = (aprendizaje.nuevosAlias || 0) + 1;
      if (previa.respuesta.length <= AUTO_MAX_RESP) autoAprenderNueva(forma, previa.respuesta);
      anotarExperiencia('aprobado', previa.pregunta, previa.respuesta);
    }
    programarGuardado();
    pintarAuto();
  }
  ultimaIA = null;
}

function autoAprenderNueva(q, a) {
  if (!red || !lista || !a) return false;
  const par = { q, a };
  agregarLetras(red, [par]);
  const tope = Math.min(2400, INICIALES + pares.length * 2);
  if (red.b1.length < tope) agregarNeuronas(red, 2);
  const ejemplos = crearEjemplos(red, [par]);
  let suma = 0, cuenta = 0;
  for (let i = 0; i < 600; i++) {
    const e = ejemplos[i % ejemplos.length];
    suma += aprender(red, e.q, e.ctx, e.correcta, 0.03, e.n);
    cuenta++;
  }
  aprendizaje.perdida = suma / Math.max(1, cuenta);
  aprendizaje.ultimaVez = Date.now();
  if (typeof contadores === 'function') contadores();
  pintarAuto();
  return true;
}

function evaluarRed(lista) {
  let exactas = 0, suma = 0;
  for (const p of lista) {
    const escrita = generar(red, p.q, Math.min(150, p.a.length + 30));
    if (escrita === p.a) exactas++;
    suma += parecido(escrita, p.a);
  }
  return { exactas, parecido: lista.length ? suma / lista.length : 0 };
}

function perdidaDe(ejemplos) {
  if (!ejemplos.length) return null;
  const salto = Math.max(1, Math.ceil(ejemplos.length / 120));
  const muestra = ejemplos.filter((_, i) => i % salto === 0);
  return muestra.reduce((s, e) => s - Math.log(adelante(red, e.q, e.ctx, e.n).p[e.correcta] + 1e-12), 0) / muestra.length;
}

function paresEntrenables() {
  const info = new Map(aprendido.map(p => [p.q, p]));
  return pares
    .filter(p => {
      const m = info.get(p.q);
      return p.a.length <= AUTO_MAX_RESP && !MOJIBAKE.test(p.a)
        && (!m || !m.d || m.auto || m.u);
    })
    .map(p => ({ ...p, ...(info.get(p.q) || {}) }))
    .sort((a, b) => (b.u ? 1 : 0) - (a.u ? 1 : 0) || a.a.length - b.a.length);
}

async function cicloAuto(forzar) {
  if (autoCorriendo) return;
  if (typeof ocupada !== 'undefined' && ocupada) return;
  if (typeof lista !== 'undefined' && !lista) {
    aprendizaje.estado = 'esperando el entrenamiento inicial';
    pintarAuto();
    if (forzar) burbuja('Todavía estoy en el entrenamiento inicial. En cuanto diga "Lista" empiezo los ciclos.', 'nota');
    return;
  }
  if (!red || !pares || !pares.length) return;
  if (!forzar && Date.now() - (aprendizaje.ultimaVez || 0) < AUTO_CADA - 5000) return;

  const cortas = paresEntrenables();
  const hechas = new Set(aprendizaje.entrenadas || []);
  const nuevas = cortas.filter(p => !hechas.has(p.q)).slice(0, AUTO_LOTE);
  const sabidas = cortas.filter(p => hechas.has(p.q));
  const falladas = sabidas.filter(p => (p.fallos || 0) > (p.ok || 0))
    .sort((a, b) => (b.fallos || 0) - (a.fallos || 0)).slice(0, 2);
  const yaRepasadas = new Set(falladas.map(p => p.q));
  const nucleo = sabidas.filter(p => !p.d && !yaRepasadas.has(p.q))
    .sort(() => Math.random() - 0.5).slice(0, Math.ceil(AUTO_REPASO / 2));
  const resto = sabidas.filter(p => p.d && !yaRepasadas.has(p.q))
    .sort(() => Math.random() - 0.5).slice(0, Math.floor(AUTO_REPASO / 2));
  const repaso = falladas.concat(nucleo, resto);
  if (!nuevas.length && !repaso.length) {
    aprendizaje.estado = 'al día';
    aprendizaje.palabras = (typeof modelo !== 'undefined' && modelo) ? modelo.palabras.length : 0;
    pintarAuto();
    return;
  }
  const usadas = new Set([...nuevas, ...repaso].map(p => p.q));
  const yaEntrenadas = cortas.filter(p => hechas.has(p.q) && !usadas.has(p.q));
  let examen = yaEntrenadas.sort(() => Math.random() - 0.5).slice(0, AUTO_EXAMEN);
  if (examen.length < 3) examen = cortas.filter(p => !usadas.has(p.q)).slice(0, 3);
  const muestra = cortas.slice().sort(() => Math.random() - 0.5).slice(0, 10);

  autoCorriendo = true;
  aprendizaje.estado = 'entrenando…';
  pintarAuto();
  try {
    const lote = nuevas.concat(repaso);
    agregarLetras(red, lote);
    const tope = Math.min(2400, INICIALES + pares.length * 2);
    if (red.b1.length < tope && nuevas.length) agregarNeuronas(red, Math.min(4, nuevas.length));
    const ejemplos = crearEjemplos(red, lote);
    if (!ejemplos.length) throw new Error('sin ejemplos');
    const perdidaAntes = perdidaDe(ejemplos);

    let pasos = 0, suma = 0, cuenta = 0;
    const pasosAhora = pasosDelCiclo();
    await new Promise(resolve => {
      const tanda = () => {
        if (typeof ocupada !== 'undefined' && ocupada) return setTimeout(tanda, 120);
        const inicio = performance.now();
        while (performance.now() - inicio < 25 && pasos < pasosAhora) {
          const e = ejemplos[pasos % ejemplos.length];
          suma += aprender(red, e.q, e.ctx, e.correcta, 0.02, e.n);
          cuenta++; pasos++;
        }
        if (pasos < pasosAhora) return setTimeout(tanda, 0);
        aprendizaje.perdida = suma / Math.max(1, cuenta);
        aprendizaje.despues = perdidaDe(ejemplos);
        aprendizaje.antes = perdidaAntes;
        aprendizaje.mejora = perdidaAntes ? Math.max(0, 1 - (aprendizaje.despues || 0) / perdidaAntes) : null;
        resolve();
      };
      tanda();
    });

    const nota = examen.length ? evaluarRed(examen) : null;
    const cobertura = muestra.length ? evaluarRed(muestra) : null;
    aprendizaje.ciclo = (aprendizaje.ciclo || 0) + 1;
    aprendizaje.ultimaVez = Date.now();
    aprendizaje.nuevos = nuevas.length;
    aprendizaje.repaso = repaso.length;
    aprendizaje.exactitud = nota ? nota.exactas : null;
    aprendizaje.parecido = nota ? nota.parecido : null;
    aprendizaje.examen = examen.length;
    aprendizaje.cobertura = cobertura ? cobertura.parecido : null;
    aprendizaje.palabras = (typeof modelo !== 'undefined' && modelo) ? modelo.palabras.length : 0;
    aprendizaje.entrenadas = [...new Set([...(aprendizaje.entrenadas || []), ...lote.map(p => p.q)])].slice(-800);
    aprendizaje.historial = (aprendizaje.historial || []).concat({
      ciclo: aprendizaje.ciclo,
      t: aprendizaje.ultimaVez,
      nuevos: nuevas.length,
      repaso: repaso.length,
      exactitud: aprendizaje.exactitud,
      examen: examen.length,
      parecido: aprendizaje.parecido,
      cobertura: aprendizaje.cobertura,
      antes: aprendizaje.antes,
      despues: aprendizaje.despues,
      mejora: aprendizaje.mejora,
      perdida: aprendizaje.perdida
    }).slice(-12);
    aprendizaje.estado = 'listo';
    if (typeof contadores === 'function') contadores();
    if (typeof dibujar === 'function') dibujar();
    guardar();
    pintarAuto();
    if (forzar || aprendizaje.ciclo % 3 === 0) {
      burbuja(`Ciclo ${aprendizaje.ciclo}: ${nuevas.length} nuevas y ${repaso.length} de repaso. Pérdida del lote: ${(aprendizaje.antes || 0).toFixed(2)} → ${(aprendizaje.despues || 0).toFixed(2)} (mejoró ${Math.round((aprendizaje.mejora || 0) * 100)}%). Retención: ${Math.round((aprendizaje.parecido || 0) * 100)}%.`, 'nota');
    }
  } catch (error) {
    aprendizaje.estado = 'error: ' + error.message;
    console.warn('autoaprendizaje', error);
    pintarAuto();
  } finally {
    autoCorriendo = false;
  }
}

function pintarAuto() {
  if (typeof document === 'undefined') return;
  const caja = document.getElementById('autoResumen');
  if (!caja) return;
  const pct = v => (v == null ? '—' : Math.round(v * 100) + '%');
  const fecha = aprendizaje.ultimaVez ? new Date(aprendizaje.ultimaVez).toLocaleString('es') : 'todavía no';
  const lineas = [
    ['Memoria', `${pares.length} preguntas guardadas · ${aprendido.filter(p => p.auto).length} formas nuevas aprendidas en el chat`],
    ['Red de letras', `${red ? red.b1.length : 0} neuronas · ${red ? red.pasos.toLocaleString('es') : 0} pasos · último lote: pérdida ${aprendizaje.antes == null ? '—' : `${aprendizaje.antes.toFixed(2)} → ${(aprendizaje.despues || 0).toFixed(2)}`} (mejoró ${pct(aprendizaje.mejora)}) · retención ${pct(aprendizaje.parecido)} · general ${pct(aprendizaje.cobertura)}`],
    ['Red de palabras', `${typeof modelo !== 'undefined' && modelo ? modelo.palabras.length.toLocaleString('es') : 0} palabras relacionadas leyendo ${textosLeidos.length} documentos (sin etiquetas)`],
    ['Ciclos', `${aprendizaje.ciclo || 0} · último: ${fecha} · ${aprendizaje.estado || 'esperando'}`],
    ['Auto-revisión', `${aprendizaje.revisiones || 0} respuestas revisadas antes de decirlas · ${aprendizaje.corregidas || 0} mejoradas o limpiadas`],
    ['Tus correcciones', `${aprendizaje.correcciones || 0} correcciones · ${aprendizaje.rechazos || 0} rechazos · ${aprendizaje.aciertos || 0} aprobaciones`]
  ];
  caja.textContent = '';
  for (const [nombre, valor] of lineas) {
    const p = document.createElement('p');
    p.className = 'pista';
    const b = document.createElement('b');
    b.textContent = nombre + ': ';
    p.append(b, document.createTextNode(valor));
    caja.appendChild(p);
  }

  const hist = document.getElementById('autoHistorial');
  if (hist) {
    hist.textContent = '';
    const lista = (aprendizaje.historial || []).slice().reverse();
    if (!lista.length) {
      const p = document.createElement('p');
      p.className = 'pista';
      p.textContent = 'Aún no hay ciclos. Enséñale algo o corrige una respuesta y empezará.';
      hist.appendChild(p);
    } else {
      for (const x of lista) {
        const p = document.createElement('p');
        p.className = 'pista';
        const hora = new Date(x.t).toLocaleTimeString('es');
        p.textContent = `Ciclo ${x.ciclo} · ${hora} · ${x.nuevos} nuevas + ${x.repaso} de repaso · pérdida ${(x.antes || 0).toFixed(2)} → ${(x.despues || 0).toFixed(2)} · retención ${Math.round((x.parecido || 0) * 100)}%`;
        hist.appendChild(p);
      }
    }
  }

  const fuentes = document.getElementById('autoFuentes');
  if (fuentes) {
    fuentes.textContent = '';
    const datos = [
      ['Cursos', `${typeof deCurso === 'function' ? deCurso().size : 0} preguntas de tus cursos`],
      ['Libros y documentos', `${typeof deLibro === 'function' ? deLibro().size : 0} preguntas leídas de ${textosLeidos.length} documentos`],
      ['Internet', 'Wikipedia y DuckDuckGo, solo cuando preguntas algo que no sé'],
      ['Tú', `${aprendizaje.correcciones || 0} correcciones y ${aprendizaje.aciertos || 0} aprobaciones`],
      ['Código', `${codigoAprendido.length} ejemplos de código guardados`]
    ];
    for (const [nombre, valor] of datos) {
      const p = document.createElement('p');
      p.className = 'pista';
      const b = document.createElement('b');
      b.textContent = nombre + ': ';
      p.append(b, document.createTextNode(valor));
      fuentes.appendChild(p);
    }
  }
}

function probarRed() {
  if (!red) return;
  const cortas = paresEntrenables();
  const muestra = cortas.slice().sort(() => Math.random() - 0.5).slice(0, 8);
  const caja = document.getElementById('autoPrueba');
  if (!muestra.length) {
    if (caja) caja.textContent = 'Todavía no hay preguntas cortas para probar.';
    return;
  }
  const nota = evaluarRed(muestra);
  if (caja) caja.textContent = `Prueba con ${muestra.length} preguntas al azar de su memoria: ${nota.exactas} escritas completas y ${Math.round(nota.parecido * 100)}% de parecido.`;
}

function iniciarAutoaprendizaje() {
  if (window.__autoIniciado) return;
  if (typeof pares === 'undefined' || !pares || typeof red === 'undefined' || !red) {
    setTimeout(iniciarAutoaprendizaje, 2000);
    return;
  }
  window.__autoIniciado = true;

  const previo = conversar;
  conversar = async function (mensaje) {
    const valoracion = clasificarValoracion(mensaje);
    if (valoracion && valoracion.tipo !== 'positivo') {
      burbuja(mensaje, 'tu');
      aplicarValoracion(valoracion);
      return;
    }
    if (valoracion) aplicarValoracion(valoracion);
    const antes = document.querySelectorAll('#chat .burbuja.ia').length;
    await previo.call(this, mensaje);
    const todas = [...document.querySelectorAll('#chat .burbuja.ia')];
    if (todas.length <= antes) return;
    registrarTurno(mensaje, todas[todas.length - 1].textContent);
  };

  const ahora = document.getElementById('autoAhora');
  if (ahora) ahora.onclick = () => cicloAuto(true);
  const completo = document.getElementById('reentrenarTodo');
  if (completo) completo.onclick = () => {
    if (typeof reentrenarTodo === 'function') reentrenarTodo();
    else cicloAuto(true);
  };
  const probar = document.getElementById('autoProbar');
  if (probar) probar.onclick = probarRed;
  pintarAuto();
  autoTimer = setInterval(() => cicloAuto(false), AUTO_CADA);
  setTimeout(() => cicloAuto(false), 8000);
}

setTimeout(() => iniciarAutoaprendizaje(), 4000);
