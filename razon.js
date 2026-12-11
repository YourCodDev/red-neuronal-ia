
const ARTICULO = '(?:un|una|el|la|los|las|todos los|todas las)';

const ordenar = t => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/ +/g, ' ').trim();

const singular = frase => frase.split(' ').map(p =>
  p.endsWith('ces') ? p.slice(0, -3) + 'z'
    : /[lrnj]es$/.test(p) ? p.slice(0, -2)
      : p.endsWith('s') ? p.slice(0, -1) : p).join(' ');

const igual = (a, b) => limpiar(a) === limpiar(b);

const corto = t => t.split(' ').length <= 3;
const NO_SUJETO = /^(que|quien|como|donde|cuando|cual|por|no|si|esto|este|esta|eso|ese|esa|se|ella|ellos|su|sus|tambi[eé]n|adem[aá]s)( |$)/;

function leerHecho(frase) {
  if (frase.includes('?')) return null;
  const m = ordenar(frase).match(new RegExp(`^(?:${ARTICULO} )?(.+?) (es|son|tiene|tienen|puede|pueden) (.+)$`));
  if (!m) return null;
  let [, sujeto, verbo, objeto] = m;
  if (NO_SUJETO.test(sujeto) || / no$/.test(sujeto) || !corto(sujeto)) return null;
  const plural = verbo.endsWith('n');
  const articulo = objeto.match(/^(un|una|unos|unas) (.+)$/);
  let relacion = verbo.startsWith('tiene') ? 'tiene' : verbo.startsWith('puede') ? 'puede' : 'es';
  if (relacion === 'es' && (articulo || plural)) {
    relacion = 'clase';
    if (articulo) objeto = articulo[2];
    if (plural) objeto = singular(objeto);
  }
  if (plural) sujeto = singular(sujeto);
  if (!corto(objeto)) return null;
  const hecho = { s: sujeto, r: relacion, o: objeto };
  if (articulo && /^(un|una)$/.test(articulo[1])) hecho.a = articulo[1];
  return hecho;
}

function leerPregunta(frase) {
  const t = ordenar(frase);
  let m = t.match(new RegExp(`^(?:qu[eé] es|qu[eé] sabes de|qui[eé]n es) (?:${ARTICULO} )?(.+)$`));
  if (m) return { tipo: 'todo', s: m[1] };
  m = t.match(new RegExp(`^qu[eé] (?:puede|pueden|sabe|saben) (?:hacer )?(?:${ARTICULO} )?(.+)$`));
  if (m) return { tipo: 'todo', s: singular(m[1]) };
  if (!frase.includes('?')) return null;

  m = t.match(new RegExp(`^(es|tiene|puede) (?:${ARTICULO} )?(\\S+) (.+)$`));
  if (m) {
    const clase = m[1] === 'es' && m[3].match(/^(?:un|una) (.+)$/);
    return { tipo: 'sino', s: m[2], r: m[1], o: clase ? clase[1] : m[3] };
  }
  const h = leerHecho(t);
  return h && { tipo: 'sino', s: h.s, r: h.r === 'clase' ? 'es' : h.r, o: h.o };
}

function deducir(hechos, sujeto) {
  const resultados = [], vistos = [sujeto];
  const cola = [{ nodo: sujeto, camino: [] }];
  while (cola.length) {
    const { nodo, camino } = cola.shift();
    for (const h of hechos.filter(h => igual(h.s, nodo))) {
      const porque = [...camino, h];
      if (!resultados.some(x => x.r === h.r && igual(x.o, h.o))) resultados.push({ r: h.r, o: h.o, a: h.a, porque });
      if (h.r === 'clase' && !vistos.some(v => igual(v, h.o))) {
        vistos.push(h.o);
        cola.push({ nodo: h.o, camino: porque });
      }
    }
  }
  return resultados;
}

const decirHecho = h => h.r === 'clase'
  ? `${h.s} es ${h.a || (h.o.endsWith('a') ? 'una' : 'un')} ${h.o}` : `${h.s} ${h.r} ${h.o}`;
const unir = lista => lista.length < 2 ? lista.join('') : lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1];

function descubrimientos(hechos) {
  const salida = [];
  for (const s of new Set(hechos.map(h => h.s))) {
    for (const d of deducir(hechos, s)) {
      const dicho = hechos.some(h => igual(h.s, s) && h.r === d.r && igual(h.o, d.o));
      if (d.porque.length > 1 && !dicho && !igual(s, d.o)) salida.push({ s, r: d.r, o: d.o, a: d.a });
    }
  }
  return salida;
}

function razonar(hechos, p) {
  const sabido = deducir(hechos, p.s);
  if (!sabido.length) return null;
  if (p.tipo === 'todo') {
    return 'Esto sé: ' + unir(sabido.map(d => decirHecho({ ...d, s: p.s }))) + '.';
  }
  const hallado = sabido.find(d => (p.r === 'es' ? d.r === 'es' || d.r === 'clase' : d.r === p.r)
    && (igual(d.o, p.o) || igual(d.o, singular(p.o))));
  return hallado ? `Sí, porque ${unir(hallado.porque.map(decirHecho))}.` : 'Falta un dato para sacar esa conclusión.';
}

function explicar(hechos, frase) {
  const h = leerHecho(ordenar(frase).replace(/^por que /, ''));
  if (!h) return null;
  const sabido = deducir(hechos, h.s);
  const hallado = sabido.find(d => (h.r === 'es' ? d.r === 'es' || d.r === 'clase' : d.r === h.r)
    && (igual(d.o, h.o) || igual(d.o, singular(h.o))));
  return hallado ? { hecho: h, porque: hallado.porque } : null;
}
