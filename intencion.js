
const PRACTICA = {
  definicion: ['que es T', 'que es un T', 'que es eso de T', 'explicame T', 'explicame que es T', 'hablame de T', 'dime que es T',
    'cuentame sobre T', 'que significa T', 'definicion de T', 'define T', 'quiero saber de T', 'que sabes de T', 'sabes que es T',
    'y eso que es', 'que viene siendo T', 'en que consiste T', 'informacion de T', 'no entiendo T', 'aclarame lo de T', 'que cosa es T', 'me explicas T', 'me puedes explicar T', 'puedes explicarme T', 'podrias decirme que es T', 'osea que es T', 'como asi T', 'q es T', 'dime q es T', 'a ver explicame T', 'no se que es T ayudame', 'ayudame a entender T', 'me puedes decir de T',
    'que es una T en T', 'que es un T en T', 'que es T en T', 'que significa T en T', 'explicame que es T en T'],
  ejemplo: ['dame un ejemplo', 'dame un ejemplo de T', 'muestrame un ejemplo', 'ejemplo de T', 'ponme un caso', 'un ejemplo por favor',
    'quiero ver un ejemplo', 'tienes un ejemplo de T', 'muestrame como se ve T', 'pon un ejemplo', 'enseñame un ejemplo', 'algun ejemplo',
    'me das un ejemplo', 'ejemplifica T', 'un caso practico de T', 'osea dame un ejemplo', 'muestrame con un ejemplo', 'a ver un ejemplo', 'ejemplo porfa', 'haz un ejemplo de T', 'como seria un ejemplo', 'y un ejemplo', 'dame una muestra de T'],
  utilidad: ['para que sirve T', 'para que me sirve', 'para que sirve eso', 'en que se usa T', 'que utilidad tiene T', 'que hace T',
    'para que se utiliza T', 'que puedo hacer con T', 'cual es la funcion de T', 'en que me ayuda T', 'de que me sirve T',
    'por que usar T', 'que se logra con T', 'para que es', 'que beneficios tiene T', 'osea para que sirve', 'y eso pa que', 'pa que sirve T', 'q hace T', 'en que me puede servir T', 'en que lo uso'],
  como: ['como se usa T', 'como uso T', 'como lo uso', 'como instalo T', 'como se instala T', 'como funciona T', 'como se hace T',
    'como hago T', 'pasos para usar T', 'como empiezo con T', 'como se ejecuta T', 'como puedo usar T', 'enseñame a usar T',
    'como se configura T', 'y como se usa', 'guia de T', 'como creo T', 'como manejo T', 'de que forma uso T', 'como hago para usar T', 'como puedo hacer con T', 'ayudame a instalar T', 'como ago T', 'enseñame como se usa', 'osea como lo hago'],
  saludo: ['hola', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'que tal', 'saludos', 'hey', 'hola que tal', 'ola', 'holi', 'que onda'],
  gracias: ['gracias', 'muchas gracias', 'te agradezco', 'mil gracias', 'gracias por la ayuda', 'muy amable', 'genial gracias', 'ok gracias'],
  despedida: ['adios', 'chao', 'hasta luego', 'nos vemos', 'hasta mañana', 'me voy', 'bye', 'hasta pronto', 'ya me tengo que ir'],
  estado: ['como estas', 'como te va', 'como andas', 'que tal estas', 'todo bien contigo', 'como te sientes hoy', 'como amaneciste', 'estas bien', 'como va todo'],
  identidad: ['quien eres', 'que eres', 'como te llamas', 'cual es tu nombre', 'eres una persona', 'eres humano', 'eres un robot', 'presentate', 'quien te hizo', 'quien te creo'],
  capacidad: ['que sabes hacer', 'que puedes hacer', 'en que me puedes ayudar', 'que sabes', 'de que podemos hablar', 'que temas manejas', 'para que sirves tu', 'ayudame', 'necesito ayuda'],
  operar: ['analiza T', 'analizar T', 'analizame T', 'analisa T', 'haz un analisis de T', 'hazme un analisis de T',
    'piensa T', 'pensar T', 'piensalo', 'razona sobre T', 'razona T', 'aplica logica a T', 'aplica la logica a T',
    'aplicar logica a T', 'contextualiza T', 'contextualizar T', 'pon en contexto T', 'ubica en contexto T',
    'busca T', 'buscar T', 'buscame T', 'consulta T', 'investiga T', 'investigame T', 'revisa T', 'revisar T',
    'revisame T', 'comprueba T', 'verifica T', 'chequea T', 'crea T', 'crear T', 'creame T', 'genera T',
    'generar T', 'generame T', 'escribe T', 'aprende que T es T', 'recuerda que T es T', 'responde T'],
  reentrenar: ['reentrena', 'reentrename', 'reentrenela', 'reentrenemela', 'reentrenarla', 'reentrena todo',
    'reentrenar todo', 'entrena todo', 'entrenar todo', 'vuelve a entrenar', 'reentrenela por favor'],
  afirmacion: ['si', 'claro', 'ok', 'vale', 'esta bien', 'de acuerdo', 'perfecto', 'entiendo', 'ya entendi', 'genial', 'muy bien', 'que bien', 'excelente', 'listo'],
  negacion: ['no', 'no gracias', 'nada', 'dejalo', 'no quiero', 'mejor no', 'asi esta bien', 'ninguno', 'olvidalo'],
  confusion: ['no entiendo', 'no te entiendo', 'no entendi', 'explicate mejor', 'como asi', 'que quieres decir', 'estoy confundido', 'no me quedo claro', 'repite', 'dilo otra vez', 'otra vez'],
  mas: ['cuentame mas', 'dime mas', 'y que mas', 'quiero saber mas', 'mas informacion', 'sigue', 'continua', 'algo mas', 'amplia eso', 'y que otra cosa',
    'ya lo dice que mas hago', 'eso ya lo dijiste que sigue', 'ya probe eso que mas hago', 'eso ya lo hice y ahora que',
    'eso ya me lo dijiste y despues', 'ya hice eso que sigo', 'ya lo vi que mas hay', 'eso ya lo se que mas',
    'me dijiste eso y despues que hago', 'ya me dijiste eso y despues que', 'ya lei eso y luego', 'leí eso y luego que',
    'ya lo use ahora que', 'lo use ahora que sigo', 'eso lo tengo claro continuemos', 'ya quedo claro siguiente paso',
    'eso quedo siguiente paso', 'ya termine eso que mas', 'ya acabe eso que sigue', 'bueno y despues de eso que sigue',
    'y ahora que hago', 'y luego que hago', 'y despues que', 'y ahora que sigue', 'listo y ahora que',
    'ya lo use ahora que hago', 'lo probe ahora que', 'y despues de hacerlo que', 'y despues de instalarlo que',
    'y despues de eso que hago', 'y despues de configurarlo que'],
  confirmacion: ['seguro', 'segura', 'estas seguro', 'estas segura', 'de verdad', 'de veras', 'en serio', 'enserio',
    'neta', 'cierto', 'es cierto', 'no es broma', 'no me engañes', 'lo dices en serio', 'me lo juras', 'en serio es asi',
    'eso es verdad', 'de verdad de verdad', 'tan asi es', 'tan seguro estas', 'seguro seguro', 'de verdad es cierto'],
  correccion: ['no es eso', 'no, es T', 'no es eso es T', 'te equivocaste', 'te equivocaste es T', 'esa no es T',
    'en realidad es T', 'no es correcto es T', 'estas mal es T', 'eso no es asi es T', 'fallaste es T',
    'no adivinaste es T', 'no, eso es T', 'mala, eso es T', 'incorrecto es T', 'no era eso, era T', 'no, eso no es T es T',
    'estas equivocada es T', 'no acertaste es T', 'no, nada que ver es T'],
  otro: ['T es T', 'el T es muy T', 'me llamo T', 'yo vivo en T', 'T', 'T T T', 'hoy hace T', 'mi T esta T', 'creo que T es T',
    'ayer fui a T', 'tengo un T', 'T tiene T', 'estoy T', 'no se', 'si claro', 'esta bien', 'T puede T', 'los T son T']
};
const CLASES = Object.keys(PRACTICA);
const RASGOS = 256, MEDIAS = 32;

const DE_PEDIR = new Set(Object.values(PRACTICA).flat().join(' ').replace(/ñ/g, 'n').split(' ').filter(p => p !== 'T'));
for (const p of ['un', 'una', 'el', 'la', 'los', 'las', 'del', 'al', 'lo', 'eso', 'esto', 'ese', 'por', 'favor', 'me', 'mi', 'tu', 'se', 'si', 'ahora', 'entonces', 'pues', 'ok', 'bueno', 'quiero', 'quisiera', 'puedes', 'podrias', 'sobre', 'mas', 'otro', 'otra', 'tambien', 'dime', 'dame']) DE_PEDIR.add(p);

function rasgosDe(frase) {
  const v = new Float32Array(RASGOS);
  const sumar = (texto, peso) => {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
    v[(h >>> 0) % RASGOS] += peso;
  };
  const palabras = frase.split(' ').filter(Boolean);
  palabras.forEach((p, i) => {
    sumar('p:' + p, 2);
    if (i) sumar('d:' + palabras[i - 1] + ' ' + p, 1);
    const t = '<' + p + '>';
    for (let k = 0; k + 3 <= t.length; k++) sumar(t.slice(k, k + 3), 0.6);
  });
  const largo = Math.hypot(...v) || 1;
  return v.map(x => x / largo * 3);
}

function pensarIntencion(red, x) {
  const h = red.W1.map((w, j) => {
    let s = red.b1[j];
    for (let i = 0; i < RASGOS; i++) s += w[i] * x[i];
    return Math.tanh(s);
  });
  const z = red.W2.map((w, k) => w.reduce((s, p, j) => s + p * h[j], red.b2[k]));
  const max = Math.max(...z), e = z.map(v => Math.exp(v - max)), total = e.reduce((a, b) => a + b, 0);
  return { h, p: e.map(v => v / total) };
}

function entrenarIntencion() {
  const al = e => (Math.random() * 2 - 1) * e;
  const red = {
    W1: Array.from({ length: MEDIAS }, () => Float32Array.from({ length: RASGOS }, () => al(0.2))),
    b1: new Array(MEDIAS).fill(0),
    W2: CLASES.map(() => Array.from({ length: MEDIAS }, () => al(0.2))),
    b2: new Array(CLASES.length).fill(0)
  };
  const ejemplos = CLASES.flatMap((c, k) => PRACTICA[c].map(f => ({ x: rasgosDe(f.replace(/ñ/g, 'n').replace(/\bT\b/g, 'tema')), k })));
  for (let vuelta = 0; vuelta < 120; vuelta++) {
    for (let n = 0; n < ejemplos.length; n++) {
      const { x, k } = ejemplos[Math.floor(Math.random() * ejemplos.length)];
      const { h, p } = pensarIntencion(red, x);
      const es = p.map((v, c) => v - (c === k ? 1 : 0));
      const eo = h.map((v, j) => es.reduce((s, e, c) => s + e * red.W2[c][j], 0) * (1 - v * v));
      es.forEach((e, c) => {
        h.forEach((v, j) => { red.W2[c][j] -= 0.05 * (e * v + 0.001 * red.W2[c][j]); });
        red.b2[c] -= 0.05 * e;
      });
      eo.forEach((e, j) => {
        for (let i = 0; i < RASGOS; i++) red.W1[j][i] -= 0.05 * (e * x[i] + 0.001 * red.W1[j][i]);
        red.b1[j] -= 0.05 * e;
      });
    }
  }
  return red;
}

const MULETILLA = /^(m+|h?m+h?|e+h+|a+h+|u+h*m*|o+h+|ja(ja)*|je(je)*|oye|aja|ey|este|osea|pues|bueno|entonces|ahora|ok|okey|vale|ya)$/;
const ABREVIADAS = { q: 'que', k: 'que', ke: 'que', xq: 'porque', pq: 'porque', pa: 'para', komo: 'como', aser: 'hacer', ago: 'hago', porfa: '', porfavor: '', comprendes: '', entiendes: '', ayudame: '', mira: '' };
const sinMuletillas = frase => frase.replace(/\bpor favor\b/g, '').split(' ')
  .map(p => (p in ABREVIADAS ? ABREVIADAS[p] : p)).filter(p => p && !MULETILLA.test(p)).join(' ');

const sinCodigoPegado = m => String(m)
  .replace(/\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?/g, ' ')
  .replace(/https?:\/\/\S+/g, ' ')
  .replace(/-{1,2}[A-Za-z][\w-]*/g, ' ')
  .replace(/\b[\w.-]+\/[\w./-]+\b/g, ' ')
  .replace(/\s{2,}/g, ' ').trim();

function entender(red, frase) {
  const palabras = frase.split(' ').filter(Boolean);
  const tema = palabras.filter(p => !DE_PEDIR.has(p));
  const marcada = palabras.map(p => (DE_PEDIR.has(p) ? p : 'tema')).filter((p, i, l) => p !== 'tema' || l[i - 1] !== 'tema').join(' ');
  const { p } = pensarIntencion(red, rasgosDe(marcada));
  const k = p.indexOf(Math.max(...p));
  return { pide: CLASES[k], seguridad: p[k], tema };
}

function conErrores(frase) {
  const palabras = frase.split(' ');
  if (Math.random() < 0.5) {
    const i = Math.floor(Math.random() * palabras.length), p = palabras[i];
    if (p.length > 3 && p !== 'tema') {
      const k = 1 + Math.floor(Math.random() * (p.length - 2)), tipo = Math.floor(Math.random() * 3);
      palabras[i] = tipo === 0 ? p.slice(0, k) + p.slice(k + 1)
        : tipo === 1 ? p.slice(0, k) + p[k + 1] + p[k] + p.slice(k + 2)
          : p.slice(0, k) + p[k] + p.slice(k);
    }
  }
  return palabras.join(' ');
}

function practicarIntencion(red, milisegundos) {
  const ejemplos = CLASES.flatMap((c, k) => PRACTICA[c].map(f => ({ f: f.replace(/ñ/g, 'n').replace(/\bT\b/g, 'tema'), k })));
  const inicio = Date.now();
  while (Date.now() - inicio < milisegundos) {
    for (let n = 0; n < 50; n++) {
      const { f, k } = ejemplos[Math.floor(Math.random() * ejemplos.length)];
      const x = rasgosDe(conErrores(f));
      const ritmo = 0.02 / (1 + (red.practicas || 0) / 200000);
      const { h, p } = pensarIntencion(red, x);
      const es = p.map((v, c) => v - (c === k ? 1 : 0));
      const eo = h.map((v, j) => es.reduce((s, e, c) => s + e * red.W2[c][j], 0) * (1 - v * v));
      es.forEach((e, c) => {
        h.forEach((v, j) => { red.W2[c][j] -= ritmo * (e * v + 0.0005 * red.W2[c][j]); });
        red.b2[c] -= ritmo * e;
      });
      eo.forEach((e, j) => {
        for (let i = 0; i < RASGOS; i++) red.W1[j][i] -= ritmo * (e * x[i] + 0.0005 * red.W1[j][i]);
        red.b1[j] -= ritmo * e;
      });
      red.practicas = (red.practicas || 0) + 1;
    }
  }
}

const FIRMA_PRACTICA = CLASES.map(c => PRACTICA[c].length).join(',');
const guardarOido = red => red && { ...red, W1: red.W1.map(w => Array.from(w, v => Math.round(v * 1e5) / 1e5)), clases: CLASES, firma: FIRMA_PRACTICA };
const abrirOido = g => (g && g.clases && g.clases.join() === CLASES.join() && g.firma === FIRMA_PRACTICA
  ? { ...g, W1: g.W1.map(w => Float32Array.from(w)) } : null);
