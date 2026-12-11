
const MAXIMO_PALABRAS = 80;

function crearMapa(frases, maximo = MAXIMO_PALABRAS) {
  const veces = new Map(), juntas = new Map();
  frases = frases.map(f => f.filter(p => !/\d/.test(p) && p.length <= 18));
  for (const palabras of frases) {
    for (const p of palabras) veces.set(p, (veces.get(p) || 0) + 1);
  }
  const elegidas = new Set([...veces].sort((a, b) => b[1] - a[1]).slice(0, maximo).map(x => x[0]));
  for (const palabras of frases) {
    const lista = palabras.filter(p => elegidas.has(p)).slice(0, 30);
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        const clave = [lista[i], lista[j]].sort().join('|');
        juntas.set(clave, (juntas.get(clave) || 0) + 1);
      }
    }
  }

  const vecinos = new Map([...elegidas].map(p => [p, []]));
  for (const [clave, n] of juntas) {
    const [a, b] = clave.split('|');
    const fuerza = n / Math.sqrt(veces.get(a) * veces.get(b));
    vecinos.get(a).push({ p: b, fuerza });
    vecinos.get(b).push({ p: a, fuerza });
  }
  for (const lista of vecinos.values()) lista.sort((a, b) => b.fuerza - a.fuerza);

  const uniones = new Map();
  for (const [a, lista] of vecinos) {
    for (const v of lista.slice(0, 3)) uniones.set([a, v.p].sort().join('|'), v.fuerza);
  }

  const grupo = new Map([...elegidas].map((p, i) => [p, i]));
  for (let vuelta = 0; vuelta < 10; vuelta++) {
    for (const [p, lista] of vecinos) {
      const votos = new Map();
      for (const v of lista.slice(0, 5)) votos.set(grupo.get(v.p), (votos.get(grupo.get(v.p)) || 0) + v.fuerza);
      const ganador = [...votos].sort((a, b) => b[1] - a[1])[0];
      if (ganador) grupo.set(p, ganador[0]);
    }
  }

  const nodos = [...elegidas].map((p, i) => ({
    p, veces: veces.get(p), grupo: grupo.get(p),
    x: Math.cos(i * 2.4) * Math.sqrt(i + 1) * 40, y: Math.sin(i * 2.4) * Math.sqrt(i + 1) * 40
  }));
  const indice = new Map(nodos.map((n, i) => [n.p, i]));
  const lineas = [...uniones].map(([clave, fuerza]) => {
    const [a, b] = clave.split('|');
    return { a: indice.get(a), b: indice.get(b), fuerza };
  });
  acomodar(nodos, lineas);
  return { nodos, lineas, vecinos };
}

function acomodar(nodos, lineas) {
  for (let paso = 0; paso < 250; paso++) {
    const calor = 1 - paso / 250;
    const mover = nodos.map(n => ({ x: -n.x * 0.01, y: -n.y * 0.01 }));
    for (let i = 0; i < nodos.length; i++) {
      for (let j = i + 1; j < nodos.length; j++) {
        const dx = nodos[i].x - nodos[j].x, dy = nodos[i].y - nodos[j].y;
        const f = 2500 / (dx * dx + dy * dy + 1);
        mover[i].x += dx * f; mover[i].y += dy * f;
        mover[j].x -= dx * f; mover[j].y -= dy * f;
      }
    }
    for (const { a, b } of lineas) {
      const dx = nodos[b].x - nodos[a].x, dy = nodos[b].y - nodos[a].y;
      const f = (Math.hypot(dx, dy) - 80) / (Math.hypot(dx, dy) + 1) * 0.08;
      mover[a].x += dx * f; mover[a].y += dy * f;
      mover[b].x -= dx * f; mover[b].y -= dy * f;
    }
    nodos.forEach((n, i) => {
      const largo = Math.hypot(mover[i].x, mover[i].y);
      const tope = Math.min(1, 20 * calor / (largo || 1));
      n.x += mover[i].x * tope;
      n.y += mover[i].y * tope;
    });
  }
}
