

const RELLENO_PDF = Uint8Array.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a'.match(/../g), h => parseInt(h, 16));
const juntarBytes = (...partes) => {
  const todo = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let i = 0;
  for (const p of partes) { todo.set(p, i); i += p.length; }
  return todo;
};
const mismosBytes = (a, b, n) => { for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; };

const GIROS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const SENOS = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));

function md5(datos) {
  const bloques = new Uint8Array(((datos.length + 8 >> 6) + 1) * 64);
  bloques.set(datos);
  bloques[datos.length] = 0x80;
  const vista = new DataView(bloques.buffer);
  vista.setUint32(bloques.length - 8, (datos.length * 8) >>> 0, true);
  vista.setUint32(bloques.length - 4, Math.floor(datos.length / 2 ** 29), true);
  const estado = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let inicio = 0; inicio < bloques.length; inicio += 64) {
    let [a, b, c, d] = estado;
    for (let i = 0; i < 64; i++) {
      const ronda = i >> 4;
      const f = ronda === 0 ? (b & c) | (~b & d) : ronda === 1 ? (d & b) | (~d & c) : ronda === 2 ? b ^ c ^ d : c ^ (b | ~d);
      const g = ronda === 0 ? i : ronda === 1 ? (5 * i + 1) % 16 : ronda === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const suma = (a + f + SENOS[i] + vista.getUint32(inicio + g * 4, true)) | 0;
      const giro = GIROS[ronda * 4 + (i % 4)];
      [a, d, c, b] = [d, c, b, (b + ((suma << giro) | (suma >>> (32 - giro)))) | 0];
    }
    [a, b, c, d].forEach((v, i) => { estado[i] = (estado[i] + v) | 0; });
  }
  const salida = new Uint8Array(16);
  estado.forEach((v, i) => new DataView(salida.buffer).setUint32(i * 4, v >>> 0, true));
  return salida;
}

function rc4(clave, datos) {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + clave[i % clave.length]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
  }
  const salida = new Uint8Array(datos.length);
  for (let n = 0, i = 0, j = 0; n < datos.length; n++) {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
    salida[n] = datos[n] ^ s[(s[i] + s[j]) & 255];
  }
  return salida;
}

const llaveAes = clave => crypto.subtle.importKey('raw', clave, 'AES-CBC', false, ['encrypt', 'decrypt']);
const aesCifrar = async (clave, iv, datos) =>
  new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, await llaveAes(clave), datos)).subarray(0, datos.length);
const aesAbrir = async (clave, iv, datos) =>
  new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, await llaveAes(clave), datos));

async function resumenNuevo(sal, version) {
  const sha = async (bits, d) => new Uint8Array(await crypto.subtle.digest('SHA-' + bits, d));
  let k = await sha(256, sal);
  if (version < 6) return k;
  let e = [0];
  for (let i = 0; i < 64 || e[e.length - 1] > i - 32; i++) {
    const repetido = juntarBytes(...Array(64).fill(k));
    e = await aesCifrar(k.subarray(0, 16), k.subarray(16, 32), repetido);
    k = await sha([256, 384, 512][e.subarray(0, 16).reduce((s, v) => s + v, 0) % 3], e);
  }
  return k.subarray(0, 32);
}

function cadenaDe(dic, nombre) {
  const m = new RegExp('/' + nombre + '(?![A-Za-z0-9])\\s*').exec(dic);
  if (!m) return new Uint8Array(0);
  let i = m.index + m[0].length;
  if (dic[i] === '<') {
    const hex = dic.slice(i + 1, dic.indexOf('>', i)).replace(/\s/g, '');
    return Uint8Array.from(hex.match(/../g) || [], h => parseInt(h, 16));
  }
  const salida = [], especial = { n: 10, r: 13, t: 9, b: 8, f: 12 };
  for (let hondo = 0; i < dic.length; i++) {
    const c = dic[i];
    if (c === '\\') {
      const octal = /^[0-7]{1,3}/.exec(dic.slice(i + 1, i + 4));
      if (octal) { salida.push(parseInt(octal[0], 8) & 255); i += octal[0].length; continue; }
      const s = dic[++i];
      if (s === '\r' && dic[i + 1] === '\n') i++;
      else if (s !== '\r' && s !== '\n') salida.push(especial[s] ?? s.charCodeAt(0));
      continue;
    }
    if (c === '(' && hondo++ === 0) continue;
    if (c === ')' && --hondo === 0) break;
    salida.push(c.charCodeAt(0));
  }
  return Uint8Array.from(salida);
}

async function abrirCifrado(todo, objetos) {
  const ref = /\/Encrypt\s+(\d+)\s+\d+\s+R/.exec(todo);
  if (!ref) return null;
  const dic = (objetos.get(Number(ref[1])) || {}).dic || '';
  if (!/\/Filter\s*\/Standard/.test(dic)) throw new Error('El PDF usa una protección que no sé abrir.');
  const numero = (nombre, normal) => Number((new RegExp('/' + nombre + '\\s+(-?\\d+)').exec(dic) || [, normal])[1]);
  const v = numero('V', 0), r = numero('R', 2);
  const largos = [...dic.matchAll(/\/Length\s+(\d+)/g)].map(m => Number(m[1])).filter(n => n >= 40);
  const bytesClave = v >= 4 ? 16 : v === 1 ? 5 : (largos[0] || 40) / 8;
  const o = cadenaDe(dic, 'O'), u = cadenaDe(dic, 'U');
  const pide = () => new Error('Este PDF pide contraseña para abrirse y no puedo leerlo.');

  const filtro = (/\/StmF\s*\/([A-Za-z0-9]+)/.exec(dic) || [, 'Identity'])[1];
  if (v >= 4 && filtro === 'Identity') return obj => obj.flujo;
  const aes = v >= 4 && /\/CFM\s*\/AESV[23]/.test(dic);

  let clave;
  if (r >= 5) {
    if (!mismosBytes(await resumenNuevo(u.subarray(32, 40), r), u, 32)) throw pide();
    const ue = cadenaDe(dic, 'UE').subarray(0, 32);
    const intermedia = await resumenNuevo(u.subarray(40, 48), r);
    const extra = await aesCifrar(intermedia, ue.subarray(16), new Uint8Array(16).fill(16));
    clave = await aesAbrir(intermedia, new Uint8Array(16), juntarBytes(ue, extra));
  } else {
    const id = /\/ID\s*\[\s*/.exec(todo);
    const id0 = id ? cadenaDe('/X ' + todo.slice(id.index + id[0].length, id.index + id[0].length + 200), 'X') : new Uint8Array(0);
    const p = new Uint8Array(4);
    new DataView(p.buffer).setInt32(0, numero('P', 0) | 0, true);
    const sinDatos = r >= 4 && /\/EncryptMetadata\s+false/.test(dic);
    clave = md5(juntarBytes(RELLENO_PDF, o.subarray(0, 32), p, id0, new Uint8Array(sinDatos ? 4 : 0).fill(255)));
    if (r >= 3) for (let i = 0; i < 50; i++) clave = md5(clave.subarray(0, bytesClave));
    clave = clave.subarray(0, bytesClave);
    let prueba = r === 2 ? rc4(clave, RELLENO_PDF) : rc4(clave, md5(juntarBytes(RELLENO_PDF, id0)));
    if (r >= 3) for (let i = 1; i < 20; i++) prueba = rc4(clave.map(b => b ^ i), prueba);
    if (!mismosBytes(prueba, u, r === 2 ? 32 : 16)) throw pide();
  }

  return async (obj, n, gen) => {
    if (/\/Type\s*\/XRef/.test(obj.dic)) return obj.flujo;
    let llave = clave;
    if (r < 5) {
      const sal = aes ? Uint8Array.of(0x73, 0x41, 0x6c, 0x54) : new Uint8Array(0);
      llave = md5(juntarBytes(clave, Uint8Array.of(n & 255, (n >> 8) & 255, (n >> 16) & 255, gen & 255, (gen >> 8) & 255), sal))
        .subarray(0, Math.min(clave.length + 5, 16));
    }
    if (!aes) return rc4(llave, obj.flujo);
    const largo = Math.floor((obj.flujo.length - 16) / 16) * 16;
    if (largo < 16) return new Uint8Array(0);
    try { return await aesAbrir(llave, obj.flujo.subarray(0, 16), obj.flujo.subarray(16, 16 + largo)); }
    catch { return new Uint8Array(0); }
  };
}


const aLatin = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return s;
};

async function descomprimir(bytes) {
  const flujo = new DecompressionStream('deflate');
  const escritor = flujo.writable.getWriter();
  escritor.write(bytes).catch(() => {});
  escritor.close().catch(() => {});
  const lector = flujo.readable.getReader();
  const trozos = [];
  try {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(value);
    }
  } catch { /* basura al final: sirve lo que ya salio */ }
  return new Uint8Array(await new Blob(trozos).arrayBuffer());
}

async function leerObjetos(bytes) {
  const todo = aLatin(bytes);
  const objetos = new Map();
  const marca = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = marca.exec(todo))) {
    const inicio = marca.lastIndex;
    let fin = todo.indexOf('endobj', inicio);
    if (fin < 0) fin = todo.length;
    const conFlujo = /stream\r?\n/.exec(todo.slice(inicio, fin));
    const obj = { dic: todo.slice(inicio, fin), flujo: null, gen: Number(m[2]) };
    if (conFlujo) {
      const desde = inicio + conFlujo.index + conFlujo[0].length;
      obj.dic = todo.slice(inicio, inicio + conFlujo.index);
      const largo = obj.dic.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
      let hasta = largo ? desde + Number(largo[1]) : -1;
      if (hasta < 0 || !/^\s*endstream/.test(todo.slice(hasta, hasta + 20))) hasta = todo.indexOf('endstream', desde);
      if (hasta < 0) hasta = todo.length;
      obj.flujo = bytes.subarray(desde, hasta);
      fin = todo.indexOf('endobj', hasta);
      if (fin < 0) fin = todo.length;
    }
    objetos.set(Number(m[1]), obj);
    marca.lastIndex = fin;
  }

  const abrir = await abrirCifrado(todo, objetos);
  if (abrir) {
    for (const [n, obj] of objetos) if (obj.flujo) obj.flujo = await abrir(obj, n, obj.gen);
  }

  const contenido = async obj => {
    if (!obj || !obj.flujo) return '';
    if (!/\/Filter/.test(obj.dic)) return aLatin(obj.flujo);
    return /\/FlateDecode/.test(obj.dic) ? aLatin(await descomprimir(obj.flujo)) : '';
  };

  for (const obj of [...objetos.values()]) {
    if (!/\/Type\s*\/ObjStm/.test(obj.dic)) continue;
    const texto = await contenido(obj);
    const primero = Number((obj.dic.match(/\/First\s+(\d+)/) || [])[1]);
    const numeros = texto.slice(0, primero).trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < numeros.length; i += 2) {
      const hasta = i + 3 < numeros.length ? primero + numeros[i + 3] : texto.length;
      objetos.set(numeros[i], { dic: texto.slice(primero + numeros[i + 1], hasta), flujo: null });
    }
  }
  return { objetos, contenido, todo };
}

function valor(dic, nombre) {
  const m = new RegExp('/' + nombre + '(?![A-Za-z0-9])\\s*').exec(dic);
  if (!m) return null;
  const resto = dic.slice(m.index + m[0].length);
  if (resto.startsWith('<<')) {
    let hondo = 0;
    for (let i = 0; i < resto.length - 1; i++) {
      if (resto[i] === '<' && resto[i + 1] === '<') { hondo++; i++; }
      else if (resto[i] === '>' && resto[i + 1] === '>') { i++; if (--hondo === 0) return resto.slice(0, i + 1); }
    }
    return resto;
  }
  if (resto.startsWith('[')) return resto.slice(0, resto.indexOf(']') + 1);
  const ref = resto.match(/^\d+\s+\d+\s+R/);
  return ref ? ref[0] : resto.split(/[\s/<>\[\]]/)[0];
}

const referencia = v => (/^\d+\s+\d+\s+R$/.test(v || '') ? Number(v.split(/\s/)[0]) : null);

function leerTabla(cmap) {
  const tabla = new Map();
  const unicode = hex => String.fromCharCode(...(hex.match(/.{4}/g) || [hex]).map(h => parseInt(h, 16)));
  const ancho = (cmap.match(/begincodespacerange\s*<([0-9a-f]+)>/i) || [, '00'])[1].length / 2;
  for (const [, bloque] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, a, b] of bloque.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) tabla.set(parseInt(a, 16), unicode(b));
  }
  for (const [, bloque] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, a, b, c] of bloque.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(<[0-9a-f]+>|\[[^\]]*\])/gi)) {
      const desde = parseInt(a, 16), hasta = Math.min(parseInt(b, 16), desde + 65535);
      const lista = c.match(/<[0-9a-f]+>/gi);
      for (let i = desde; i <= hasta; i++) {
        if (c.startsWith('[')) {
          if (lista[i - desde]) tabla.set(i, unicode(lista[i - desde].slice(1, -1)));
        } else {
          const base = unicode(c.slice(1, -1));
          tabla.set(i, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + i - desde));
        }
      }
    }
  }
  return { tabla, ancho };
}

const OESTE = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const sinTabla = c => (c >= 128 && c < 160 ? OESTE[c - 128] : c < 32 ? '' : String.fromCharCode(c));

const NOMBRES = {
  space: ' ', period: '.', comma: ',', colon: ':', semicolon: ';', hyphen: '-', minus: '-', endash: '–', emdash: '—', underscore: '_',
  exclam: '!', exclamdown: '¡', question: '?', questiondown: '¿', quotedbl: '"', quotesingle: "'", quoteleft: '‘', quoteright: '’',
  quotedblleft: '“', quotedblright: '”', guillemotleft: '«', guillemotright: '»', parenleft: '(', parenright: ')',
  bracketleft: '[', bracketright: ']', braceleft: '{', braceright: '}', slash: '/', backslash: '\\', bar: '|',
  dollar: '$', numbersign: '#', percent: '%', ampersand: '&', asterisk: '*', plus: '+', equal: '=', less: '<', greater: '>',
  at: '@', asciicircum: '^', asciitilde: '~', grave: '`', degree: '°', bullet: '•', periodcentered: '·', ellipsis: '…',
  ordfeminine: 'ª', ordmasculine: 'º', copyright: '©', registered: '®', trademark: '™', euro: '€', section: '§',
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', dotlessi: 'i'
};
const TILDES = { acute: '́', grave: '̀', circumflex: '̂', dieresis: '̈', tilde: '̃', cedilla: '̧', ring: '̊' };

function letraDeNombre(nombre) {
  const n = nombre.replace(/(small|\.sc|oldstyle)$/, '');
  if (n in NOMBRES) return NOMBRES[n];
  const letra = n !== nombre ? n.toLowerCase() : n;
  if (/^[A-Za-z]$/.test(letra)) return letra;
  const con = letra.match(/^([A-Za-z])(acute|grave|circumflex|dieresis|tilde|cedilla|ring)$/);
  if (con) return (con[1] + TILDES[con[2]]).normalize('NFC');
  const uni = n.match(/^uni([0-9A-F]{4})$/);
  return uni ? String.fromCharCode(parseInt(uni[1], 16)) : null;
}

function leerNombres(codificacion) {
  const lista = /\/Differences\s*\[([^\]]*)\]/.exec(codificacion);
  const mapa = new Map();
  let codigo = 0;
  for (const [p] of lista ? lista[1].matchAll(/\d+|\/[^\s/]+/g) : []) {
    if (p[0] !== '/') { codigo = Number(p); continue; }
    const letra = letraDeNombre(p.slice(1));
    if (letra !== null) mapa.set(codigo, letra);
    codigo++;
  }
  return mapa;
}

function descifrar(crudo, letra) {
  if (letra && !letra.tabla && !letra.compuesta && letra.nombres && letra.nombres.size) {
    return Array.from(crudo, c => letra.nombres.get(c.charCodeAt(0)) ?? sinTabla(c.charCodeAt(0))).join('');
  }
  if (!letra) return [...crudo].map(c => sinTabla(c.charCodeAt(0))).join('');
  if (!letra.tabla && letra.mac) return new TextDecoder('macintosh').decode(Uint8Array.from(crudo, c => c.charCodeAt(0))).replace(/[\u0000-\u001f]/g, '');
  if (!letra.tabla) return letra.compuesta ? '' : [...crudo].map(c => sinTabla(c.charCodeAt(0))).join('');
  let salida = '';
  for (let i = 0; i < crudo.length; i += letra.ancho) {
    let codigo = 0;
    for (let k = 0; k < letra.ancho; k++) codigo = codigo * 256 + (crudo.charCodeAt(i + k) || 0);
    salida += letra.tabla.get(codigo) ?? (letra.compuesta ? '' : sinTabla(codigo));
  }
  return salida;
}

const PIEZA = /\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\)|<<|>>|<[0-9a-fA-F\s]*>|\[|\]|\/[^\s/<>\[\]()]*|[^\s/<>\[\]()]+/g;
const ESCAPES = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };

const cadena = p => (p[0] === '('
  ? p.slice(1, -1).replace(/\\([0-7]{1,3}|\r\n|[\s\S])/g, (_, e) =>
    /^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8)) : /^[\r\n]/.test(e) ? '' : ESCAPES[e] || e)
  : (p.slice(1, -1).replace(/\s/g, '') + '0').replace(/(..)|./g, (_, h) => (h ? String.fromCharCode(parseInt(h, 16)) : '')));

function leerAnchos(fuente, objetos) {
  const anchos = new Map();
  const seguir = v => (referencia(v) !== null ? (objetos.get(referencia(v)) || {}).dic || '' : v || '');
  if (/\/Type0/.test(fuente)) {
    const hija = seguir(valor(fuente, 'DescendantFonts')).match(/(\d+)\s+\d+\s+R/);
    const dic = hija ? (objetos.get(Number(hija[1])) || {}).dic || '' : '';
    let lista = '';
    const m = /\/W\s*(\[|\d+\s+\d+\s+R)/.exec(dic);
    if (m && m[1] !== '[') lista = seguir(m[1]);
    else if (m) {
      let hondo = 0, i = m.index + m[0].length - 1;
      const desde = i;
      do { if (dic[i] === '[') hondo++; else if (dic[i] === ']') hondo--; i++; } while (hondo && i < dic.length);
      lista = dic.slice(desde, i);
    }
    for (const [, a, grupo, b, w] of lista.trim().slice(1, -1).matchAll(/(\d+)\s*(?:\[([^\]]*)\]|\s(\d+)\s+(-?[\d.]+))/g)) {
      if (grupo !== undefined) grupo.trim().split(/\s+/).forEach((x, i) => anchos.set(Number(a) + i, Number(x)));
      else for (let c = Number(a); c <= Math.min(Number(b), Number(a) + 65535); c++) anchos.set(c, Number(w));
    }
    return { anchos, normal: Number(valor(dic, 'DW') || 1000) };
  }
  const primero = Number(valor(fuente, 'FirstChar') || 0);
  seguir(valor(fuente, 'Widths')).replace(/[\[\]]/g, ' ').trim().split(/\s+/).filter(Boolean)
    .forEach((x, i) => anchos.set(primero + i, Number(x)));
  return { anchos, normal: 500 };
}

function avance(crudo, letra) {
  const paso = (letra && letra.compuesta && letra.ancho) || (letra && letra.compuesta ? 2 : 1);
  let total = 0;
  for (let i = 0; i < crudo.length; i += paso) {
    let codigo = 0;
    for (let k = 0; k < paso; k++) codigo = codigo * 256 + (crudo.charCodeAt(i + k) || 0);
    total += (letra && letra.anchos && letra.anchos.get(codigo)) ?? (letra && letra.normal) ?? 500;
  }
  return total;
}

function leerInstrucciones(codigo, letras) {
  let salida = '', letra = null, pila = [], y = null, tam = 1;
  let escala = 1, linea = 0, x = 0;
  const escribir = t => {
    const crudo = cadena(t);
    salida += descifrar(crudo, letra);
    x += avance(crudo, letra) / 1000 * tam * escala;
  };
  const salto = () => { if (salida && !salida.endsWith('\n')) salida += '\n'; };
  const hueco = () => { if (salida && !/\s$/.test(salida)) salida += ' '; };
  for (const [p] of codigo.replace(/\bBI\b[\s\S]*?\bEI\b/g, ' ').matchAll(PIEZA)) {
    if (p[0] === '(' || (p[0] === '<' && p !== '<<') || p[0] === '/' || /^[-+.\d]/.test(p) || p === '[' || p === ']') {
      pila.push(p);
      continue;
    }
    const numero = i => Number(pila[pila.length - i]);
    if (p === 'Tf') { letra = letras.get((pila[pila.length - 2] || '').slice(1)) || null; tam = Math.abs(numero(1)) || 1; }
    else if (p === 'Tm') {
      const nuevaY = numero(1), nuevaX = numero(2);
      escala = Math.abs(numero(6)) || 1;
      if (y !== null && Math.abs(nuevaY - y) > 2) salto();
      else if (y !== null && (nuevaX - x > tam * escala * 0.18 || nuevaX < x - tam * escala)) hueco();
      y = nuevaY;
      linea = x = nuevaX;
    } else if (p === 'Td' || p === 'TD') {
      linea += numero(2) * escala;
      if (Math.abs(numero(1)) > 0.5) { salto(); if (y !== null) y += numero(1) * escala; }
      else if (linea - x > tam * escala * 0.18) hueco();
      x = linea;
    } else if (p === 'T*') { salto(); x = linea; }
    else if (p === 'ET') { /* el siguiente bloque decide si hay salto */ }
    else if (p === 'Tj' || p === "'" || p === '"') {
      if (p !== 'Tj') salto();
      const t = pila[pila.length - 1];
      if (t) escribir(t);
    } else if (p === 'TJ') {
      for (const t of pila.slice(pila.lastIndexOf('[') + 1)) {
        if (t[0] === '(' || t[0] === '<') escribir(t);
        else {
          x -= Number(t) / 1000 * tam * escala || 0;
          if (Number(t) < -180) hueco();
        }
      }
    }
    pila = [];
  }
  return salida;
}

async function textoDePdf(bytes) {
  const { objetos, contenido, todo } = await leerObjetos(bytes);
  if (!todo.startsWith('%PDF') && todo.indexOf('%PDF') < 0) throw new Error('No parece un PDF.');
  const dic = v => (referencia(v) !== null ? (objetos.get(referencia(v)) || {}).dic || '' : v || '');

  const paginas = [], vistas = new Set();
  const recorrer = (n, recursos) => {
    const obj = objetos.get(n);
    if (!obj || vistas.has(n)) return;
    vistas.add(n);
    const propios = valor(obj.dic, 'Resources') || recursos;
    const hijos = dic(valor(obj.dic, 'Kids'));
    if (hijos) for (const [, h] of hijos.matchAll(/(\d+)\s+\d+\s+R/g)) recorrer(Number(h), propios);
    else paginas.push({ dic: obj.dic, recursos: propios });
  };
  const raiz = [...objetos.values()].find(o => /\/Type\s*\/Catalog/.test(o.dic));
  if (raiz) recorrer(referencia(valor(raiz.dic, 'Pages')), null);
  if (!paginas.length) {
    for (const o of objetos.values()) {
      if (/\/Type\s*\/Page(?![a-z])/i.test(o.dic)) paginas.push({ dic: o.dic, recursos: valor(o.dic, 'Resources') });
    }
  }

  const tablas = new Map();
  const letrasDe = async recursos => {
    const letras = new Map();
    const lista = dic(valor(dic(recursos), 'Font'));
    for (const [, nombre, n] of lista.matchAll(/\/([^\s/<>\[\]()]+)\s+(\d+)\s+\d+\s+R/g)) {
      if (!tablas.has(n)) {
        const fuente = (objetos.get(Number(n)) || {}).dic || '';
        const mapa = referencia(valor(fuente, 'ToUnicode'));
        const leida = mapa !== null ? leerTabla(await contenido(objetos.get(mapa))) : {};
        tablas.set(n, { ...leida, ...leerAnchos(fuente, objetos), compuesta: /\/Type0/.test(fuente), mac: /\/MacRomanEncoding|\b128\s*\/Adieresis\b/.test(fuente + dic(valor(fuente, 'Encoding'))), nombres: leerNombres(fuente + dic(valor(fuente, 'Encoding'))) });
      }
      letras.set(nombre, tablas.get(n));
    }
    return letras;
  };

  const leerBloque = async (codigo, recursos, hondo) => {
    const letras = await letrasDe(recursos);
    const bloques = dic(valor(dic(recursos), 'XObject'));
    let salida = '', desde = 0;
    for (const m of codigo.matchAll(/\/([^\s/<>\[\]()]+)\s+Do\b/g)) {
      const ref = bloques.match(new RegExp('/' + m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+(\\d+)\\s+\\d+\\s+R'));
      const obj = ref && objetos.get(Number(ref[1]));
      if (!obj || hondo > 3 || !/\/Subtype\s*\/Form/.test(obj.dic)) continue;
      salida += leerInstrucciones(codigo.slice(desde, m.index), letras) + '\n';
      salida += await leerBloque(await contenido(obj), valor(obj.dic, 'Resources') || recursos, hondo + 1) + '\n';
      desde = m.index + m[0].length;
    }
    return salida + leerInstrucciones(codigo.slice(desde), letras);
  };

  const codigoDe = async pagina => {
    let refs = valor(pagina.dic, 'Contents') || '';
    const directo = referencia(refs) !== null && objetos.get(referencia(refs));
    if (directo && !directo.flujo) refs = directo.dic;
    let codigo = '';
    for (const [, n] of refs.matchAll(/(\d+)\s+\d+\s+R/g)) codigo += await contenido(objetos.get(Number(n))) + '\n';
    return codigo;
  };

  let texto = '';
  for (const [i, pagina] of paginas.entries()) {
    const leido = await leerBloque(await codigoDe(pagina), pagina.recursos, 0);
    texto += leido + '\n\n';
    mostrarProceso('pagina', { n: i + 1, total: paginas.length, texto: leido });
    if (i % 4 === 0) await new Promise(r => setTimeout(r));
  }

  if ((texto.match(/\p{L}/gu) || []).length < paginas.length * 20) {
    const avisar = typeof avisoPdf === 'function' ? avisoPdf : () => {};
    const visto = await leerDibujado(paginas.map(p => () => codigoDe(p)), avisar);
    if ((visto.match(/\p{L}/gu) || []).length > (texto.match(/\p{L}/gu) || []).length) texto = visto;
  }

  texto += await textoDeImagenesPdf(objetos, paginas, dic);

  texto = arreglarTexto(texto).replace(/\.{4,}/g, ' ').normalize('NFKC').replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const letrasLeidas = (texto.match(/\p{L}/gu) || []).length;
  if (letrasLeidas < 20) throw new Error('No encontré texto: puede que sean páginas escaneadas (fotos).');
  if (letrasLeidas < texto.replace(/\s/g, '').length * 0.5) throw new Error('El texto salió ilegible: ese PDF usa un tipo de letra que todavía no sé leer.');
  return { texto, paginas: paginas.length };
}



const OCR_LETRAS = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789áéíóúñÁÉÍÓÚÑ.,:;¿?¡!()[]{}<>=+-*/$#%&@_"\'|\\'].concat('ﬁ', 'ﬂ');
const OCR_FUENTES = ['Arial', 'Calibri', 'Segoe UI', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Century Gothic', 'Franklin Gothic Medium',
  'Times New Roman', 'Georgia', 'Cambria', 'Candara', 'Corbel', 'Consolas', 'Courier New', 'Arial Narrow', 'Gill Sans MT',
  'Lucida Bright', 'Lucida Sans Unicode', 'Palatino Linotype', 'Book Antiqua', 'Bahnschrift'];
const OCR_LADO = 16, OCR_ENTRADAS = OCR_LADO * OCR_LADO + 8, OCR_OCULTAS = 128;
let redDeLetras = null;

const ocrLienzo = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
};

function ocrRasgos(ctx, caja, arriba, abajo, ancho) {
  const chico = ocrRasgos.chico || (ocrRasgos.chico = ocrLienzo(OCR_LADO, OCR_LADO));
  const mayor = Math.max(caja.w, caja.h), e = OCR_LADO / mayor;
  chico.clearRect(0, 0, OCR_LADO, OCR_LADO);
  chico.drawImage(ctx.canvas, caja.x, caja.y, caja.w, caja.h, (OCR_LADO - caja.w * e) / 2, (OCR_LADO - caja.h * e) / 2, caja.w * e, caja.h * e);
  const datos = chico.getImageData(0, 0, OCR_LADO, OCR_LADO).data;
  const x = new Float32Array(OCR_ENTRADAS);
  for (let i = 0; i < OCR_LADO * OCR_LADO; i++) x[i] = datos[i * 4 + 3] / 255;
  const medidas = [arriba, abajo, ancho, arriba - abajo];
  medidas.forEach((v, i) => { x[OCR_LADO * OCR_LADO + i * 2] = v * 2; x[OCR_LADO * OCR_LADO + i * 2 + 1] = v * v; });
  return x;
}

function ocrCaja(ctx) {
  const { width: w, height: h } = ctx.canvas;
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function ocrPensar(red, x) {
  const h = new Float32Array(OCR_OCULTAS);
  const usados = [];
  for (let i = 0; i < OCR_ENTRADAS; i++) if (x[i]) usados.push(i);
  for (let j = 0; j < OCR_OCULTAS; j++) {
    const w = red.w1[j];
    let s = red.b1[j];
    for (const i of usados) s += w[i] * x[i];
    h[j] = Math.tanh(s);
  }
  const z = red.w2.map((w, k) => { let s = red.b2[k]; for (let j = 0; j < OCR_OCULTAS; j++) s += w[j] * h[j]; return s; });
  const alto = Math.max(...z);
  const p = z.map(v => Math.exp(v - alto));
  const suma = p.reduce((a, b) => a + b, 0);
  return { h, p: p.map(v => v / suma), usados };
}

async function ocrEntrenar(avisar) {
  const ctx = ocrLienzo(140, 140);
  const ejemplos = [];
  for (const fuente of OCR_FUENTES) {
    avisar(`Aprendiendo a ver letras: ${fuente}…`);
    for (const estilo of ['', 'bold ', 'italic ']) {
      ctx.font = `${estilo}64px "${fuente}"`;
      const mayuscula = ctx.measureText('H').actualBoundingBoxAscent;
      OCR_LETRAS.forEach((letra, k) => {
        ctx.clearRect(0, 0, 140, 140);
        ctx.font = `${estilo}64px "${fuente}"`;
        ctx.fillText(letra, 35, 95);
        const c = ocrCaja(ctx);
        if (c) ejemplos.push({ k, x: ocrRasgos(ctx, c, (95 - c.y) / mayuscula, (95 - c.y - c.h) / mayuscula, c.w / mayuscula) });
      });
    }
    await new Promise(r => setTimeout(r));
  }
  const al = e => (Math.random() * 2 - 1) * e;
  const red = {
    w1: Array.from({ length: OCR_OCULTAS }, () => Float32Array.from({ length: OCR_ENTRADAS }, () => al(0.1))),
    b1: new Float32Array(OCR_OCULTAS),
    w2: OCR_LETRAS.map(() => Float32Array.from({ length: OCR_OCULTAS }, () => al(0.1))),
    b2: new Float32Array(OCR_LETRAS.length)
  };
  const VUELTAS = 30;
  for (let vuelta = 0; vuelta < VUELTAS; vuelta++) {
    avisar(`La red de letras dibujadas está estudiando: ${Math.round(vuelta / VUELTAS * 100)}%`);
    await new Promise(r => setTimeout(r));
    const ritmo = 0.04 / (1 + vuelta / 10);
    for (let i = ejemplos.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ejemplos[i], ejemplos[j]] = [ejemplos[j], ejemplos[i]];
    }
    for (const { x, k } of ejemplos) {
      const { h, p, usados } = ocrPensar(red, x);
      if (p[k] > 0.995) continue;
      const eh = new Float32Array(OCR_OCULTAS);
      for (let c = 0; c < p.length; c++) {
        const e = p[c] - (c === k ? 1 : 0);
        if (Math.abs(e) < 0.002) continue;
        const w = red.w2[c];
        for (let j = 0; j < OCR_OCULTAS; j++) { eh[j] += e * w[j]; w[j] -= ritmo * e * h[j]; }
        red.b2[c] -= ritmo * e;
      }
      for (let j = 0; j < OCR_OCULTAS; j++) {
        const g = ritmo * eh[j] * (1 - h[j] * h[j]);
        const w = red.w1[j];
        for (const i of usados) w[i] -= g * x[i];
        red.b1[j] -= g;
      }
    }
  }
  red.acierto = ejemplos.filter(({ x, k }) => { const { p } = ocrPensar(red, x); return p.indexOf(Math.max(...p)) === k; }).length / ejemplos.length;
  return red;
}

function ocrFiguras(codigo) {
  const figuras = [], pila = [], guardadas = [];
  let m = [1, 0, 0, 1, 0, 0], camino = [], trozo = null;
  const punto = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const cerrar = () => { if (trozo && trozo.ops.length > 1) camino.push(trozo); trozo = null; };
  const agregar = (tipo, nums) => {
    if (!trozo) return;
    const pts = [];
    for (let i = 0; i < nums.length; i += 2) pts.push(punto(nums[i], nums[i + 1]));
    for (const [x, y] of pts) {
      trozo.x0 = Math.min(trozo.x0, x); trozo.x1 = Math.max(trozo.x1, x);
      trozo.y0 = Math.min(trozo.y0, y); trozo.y1 = Math.max(trozo.y1, y);
    }
    trozo.ops.push([tipo, pts]);
  };
  for (const [t] of codigo.matchAll(/[-+]?(?:\d+\.?\d*|\.\d+)|\/[^\s]+|[A-Za-z*'"]+/g)) {
    const c = t.charCodeAt(0);
    if (c <= 57 && c !== 42 && c !== 39 && c !== 34) { pila.push(c === 47 ? 0 : Number(t)); continue; }
    if (t === 'm') { cerrar(); trozo = { ops: [], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; agregar('M', pila.slice(-2)); }
    else if (t === 'l') agregar('L', pila.slice(-2));
    else if (t === 'c') agregar('C', pila.slice(-6));
    else if (t === 'v' || t === 'y') agregar('Q', pila.slice(-4));
    else if (t === 'f' || t === 'F' || t === 'f*' || t === 'B' || t === 'b') {
      cerrar();
      for (const s of camino) figuras.push({ x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, partes: [s] });
      camino = [];
    } else if (t === 'n' || t === 'S' || t === 's') { camino = []; trozo = null; }
    else if (t === 'q') guardadas.push(m);
    else if (t === 'Q') m = guardadas.pop() || m;
    else if (t === 'cm') {
      const [a, b, c2, d, e, f] = pila.slice(-6);
      m = [a * m[0] + b * m[2], a * m[1] + b * m[3], c2 * m[0] + d * m[2], c2 * m[1] + d * m[3], e * m[0] + f * m[2] + m[4], e * m[1] + f * m[3] + m[5]];
    }
    pila.length = 0;
  }
  const utiles = figuras.filter(f => f.y1 - f.y0 < 40 && f.x1 - f.x0 < 40 && !(f.x1 - f.x0 > 14 && f.y1 - f.y0 < 1.2));
  utiles.sort((a, b) => a.x0 - b.x0 || (b.x1 - b.x0) - (a.x1 - a.x0));
  const letras = [];
  for (const f of utiles) {
    let dentroDe = null;
    for (let i = letras.length - 1; i >= 0 && f.x0 - letras[i].x0 < 40; i--) {
      const o = letras[i];
      if (f.x0 >= o.x0 - 0.2 && f.x1 <= o.x1 + 0.2 && f.y0 >= o.y0 - 0.2 && f.y1 <= o.y1 + 0.2) { dentroDe = o; break; }
    }
    if (dentroDe) dentroDe.partes.push(...f.partes);
    else letras.push(f);
  }
  return letras;
}

const ocrMediana = v => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] || 0;

function ocrRenglones(figuras) {
  const alto = ocrMediana(figuras.map(f => f.y1 - f.y0).filter(h => h > 2));
  const centro = f => (f.y0 + f.y1) / 2;
  const grandes = figuras.filter(f => f.y1 - f.y0 >= alto * 0.7).sort((a, b) => centro(b) - centro(a));
  const renglones = [];
  for (const f of grandes) {
    let r = renglones[renglones.length - 1];
    if (!r || r.centro - centro(f) > alto * 0.75) renglones.push(r = { centro: centro(f), figuras: [] });
    r.figuras.push(f);
    r.centro += (centro(f) - r.centro) / Math.min(r.figuras.length, 6);
  }
  for (const r of renglones) r.base = ocrMediana(r.figuras.map(f => f.y0));
  for (const f of figuras) {
    if (f.y1 - f.y0 >= alto * 0.7) continue;
    const centro = (f.y0 + f.y1) / 2;
    let mejor = null, cerca = alto * 1.7;
    for (const r of renglones) {
      const d = Math.abs(centro - (r.base + alto * 0.5));
      if (d < cerca && r.figuras.some(o => f.x0 < o.x1 + alto * 2 && f.x1 > o.x0 - alto * 2)) { mejor = r; cerca = d; }
    }
    if (mejor) mejor.figuras.push(f);
  }
  for (const r of renglones) {
    r.figuras.sort((a, b) => a.x0 - b.x0);
    const juntas = [];
    for (const f of r.figuras) {
      const a = juntas[juntas.length - 1];
      const comun = a ? Math.min(a.x1, f.x1) - Math.max(a.x0, f.x0) : 0;
      const encima = a && (f.y0 >= a.y1 - 0.3 || a.y0 >= f.y1 - 0.3);
      if (a && encima && comun > Math.min(a.x1 - a.x0, f.x1 - f.x0) * 0.5) {
        juntas[juntas.length - 1] = { x0: Math.min(a.x0, f.x0), y0: Math.min(a.y0, f.y0), x1: Math.max(a.x1, f.x1), y1: Math.max(a.y1, f.y1), partes: (a.partes || [a]).concat(f.partes || [f]) };
      } else juntas.push(f);
    }
    r.figuras = juntas;
    const tops = juntas.map(f => f.y1 - r.base).sort((a, b) => a - b);
    r.mayuscula = tops[Math.floor(tops.length * 0.9)] || alto;
  }
  return renglones;
}

function ocrQueEs(red, figura, renglon, vistas) {
  const H = renglon.mayuscula, w = figura.x1 - figura.x0, h = figura.y1 - figura.y0;
  const arriba = (figura.y1 - renglon.base) / H, abajo = (figura.y0 - renglon.base) / H;
  const e = 56 / Math.max(w, h, 0.1);
  const trazo = figura.partes.map(s => s.ops.map(([t, pts]) =>
    t + pts.map(([x, y]) => Math.round((x - figura.x0) * e) + ' ' + Math.round((figura.y1 - y) * e)).join(' ')).join('') + 'Z').join('');
  const clave = trazo + '|' + Math.round(arriba * 8) + ' ' + Math.round(abajo * 8) + ' ' + Math.round(w / H * 8);
  let letra = vistas.get(clave);
  if (letra !== undefined) return letra;
  const ctx = ocrQueEs.ctx || (ocrQueEs.ctx = ocrLienzo(60, 60));
  ctx.clearRect(0, 0, 60, 60);
  ctx.fill(new Path2D(trazo), 'evenodd');
  const caja = ocrCaja(ctx);
  letra = '';
  if (caja) {
    const { p } = ocrPensar(red, ocrRasgos(ctx, caja, arriba, abajo, w / H));
    const k = p.indexOf(Math.max(...p));
    if (p[k] > 0.2) letra = OCR_LETRAS[k];
  }
  vistas.set(clave, letra);
  return letra;
}

function ocrCorregir(palabra) {
  if (/\d/.test(palabra) && /^[\dlIoO.,]+$/.test(palabra)) return palabra.replace(/[lI]/g, '1').replace(/[oO]/g, '0');
  let p = palabra.replace(/I(?=\*)|(?<=\*)I/g, '/').replace(/^(\(?)II(?=\p{Ll}|\)|$)/u, '$1//');
  if (/^\p{Lu}[\p{Lu}l0osvwxzc]{2,}[.,:]?$/u.test(p) && (p.match(/\p{Lu}/gu) || []).length > 2) return p.replace(/l/g, 'I').replace(/0/g, 'O').toUpperCase();
  if (/^(EI|AI|DeI)$/.test(p)) return p.slice(0, -1) + 'l';
  if (!/\p{Ll}/u.test(p)) return p;
  if (!/[2-9]/.test(p)) p = p.replace(/(?<=\p{L})0|0(?=\p{L})/gu, 'o');
  return p.replace(/(?<=\p{L})I(?=\p{Ll}|[0-9.,:;()]|$)/gu, 'l')
    .replace(/^I(?=[aeiouáéíóú])/u, 'l')
    .replace(/(?<=\p{Ll})\|(?=\p{Ll})/gu, 'l')
    .replace(/(?<=\p{Ll}{2})[SCJOVWXZ](?=\p{Ll}|$)/gu, c => c.toLowerCase());
}

function ocrTextoDePagina(red, codigo, vistas) {
  const figuras = ocrFiguras(codigo);
  if (figuras.length < 3) return '';
  const renglones = ocrRenglones(figuras);
  const medio = (Math.min(...figuras.map(f => f.x0)) + Math.max(...figuras.map(f => f.x1))) / 2;
  const tramos = [], cajas = [];
  for (const r of renglones) {
    let tramo = null, fin = 0;
    for (const f of r.figuras) {
      const letra = ocrQueEs(red, f, r, vistas);
      cajas.push({ figura: f, letra });
      const hueco = f.x0 - fin;
      if (!tramo || hueco > r.mayuscula * 2.2) tramos.push(tramo = { x0: f.x0, x1: f.x1, texto: '' });
      else if (hueco > r.mayuscula * 0.27) tramo.texto += ' ';
      tramo.texto += letra;
      tramo.x1 = Math.max(tramo.x1, f.x1);
      fin = tramo.x1;
    }
  }
  mostrarProceso('dibujadas', { cajas, texto: tramos.map(t => t.texto).join('\n') });
  const cruzan = tramos.filter(t => t.x0 < medio - 12 && t.x1 > medio + 12).length;
  if (cruzan < tramos.length * 0.2) tramos.sort((a, b) => (a.x0 >= medio - 12) - (b.x0 >= medio - 12));
  return tramos.map(t => t.texto.normalize('NFKC').split(' ').map(ocrCorregir).join(' ')).join('\n');
}

function ocrManchas(imagen) {
  const { width: W, height: H, data } = imagen;
  const luz = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) luz[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8;
  const LADO = 48, cx = Math.ceil(W / LADO), cy = Math.ceil(H / LADO);
  const fondos = new Float32Array(cx * cy);
  for (let by = 0; by < cy; by++) {
    for (let bx = 0; bx < cx; bx++) {
      const veces = new Uint32Array(32);
      for (let y = by * LADO; y < Math.min(H, (by + 1) * LADO); y += 2) {
        for (let x = bx * LADO; x < Math.min(W, (bx + 1) * LADO); x += 2) veces[luz[y * W + x] >> 3]++;
      }
      fondos[by * cx + bx] = veces.indexOf(Math.max(...veces)) * 8 + 4;
    }
  }
  const fuerza = new Float32Array(cx * cy);
  const zona = (x, y) => Math.floor(y / LADO) * cx + Math.floor(x / LADO);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const z = zona(x, y), d = Math.abs(luz[y * W + x] - fondos[z]);
      if (d > fuerza[z]) fuerza[z] = d;
    }
  }
  const tinta = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const z = zona(x, y), d = Math.abs(luz[y * W + x] - fondos[z]);
      if (d > Math.max(40, fuerza[z] * 0.5)) tinta[y * W + x] = Math.min(255, Math.round(d / fuerza[z] * 255));
    }
  }
  const visto = new Uint8Array(W * H), manchas = [], pila = [];
  for (let i = 0; i < W * H; i++) {
    if (!tinta[i] || visto[i]) continue;
    const puntos = [];
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    visto[i] = 1;
    pila.push(i);
    while (pila.length) {
      const p = pila.pop(), x = p % W, y = (p - x) / W;
      puntos.push(p);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const q = p + dy * W + dx;
          if (x + dx >= 0 && x + dx < W && q >= 0 && q < W * H && tinta[q] && !visto[q]) { visto[q] = 1; pila.push(q); }
        }
      }
    }
    const ancho = x1 - x0 + 1, alto = y1 - y0 + 1;
    if (puntos.length < 6 || alto > 160 || ancho > 220 || (ancho > alto * 6 && alto < 12) || (alto > ancho * 12 && ancho < 6)) continue;
    manchas.push({ x0, x1: x1 + 1, y0: H - y1 - 1, y1: H - y0, puntos });
  }
  return { manchas, tinta, W };
}

function ocrMirar(red, puntos, renglon, tinta, W) {
  let x0 = Infinity, x1 = 0, f0 = Infinity, f1 = 0;
  for (const p of puntos) {
    const x = p % W, fila = (p - x) / W;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); f0 = Math.min(f0, fila); f1 = Math.max(f1, fila);
  }
  const w = x1 - x0 + 1, h = f1 - f0 + 1, R = renglon.mayuscula, alto = renglon.altoImagen;
  const ctx = ocrLienzo(w, h), imagen = ctx.createImageData(w, h);
  for (const p of puntos) imagen.data[((Math.floor(p / W) - f0) * w + (p % W - x0)) * 4 + 3] = tinta[p];
  ctx.putImageData(imagen, 0, 0);
  const { p } = ocrPensar(red, ocrRasgos(ctx, { x: 0, y: 0, w, h }, (alto - f0 - renglon.base) / R, (alto - f1 - 1 - renglon.base) / R, w / R));
  const k = p.indexOf(Math.max(...p));
  return { letra: OCR_LETRAS[k].replace('|', 'l'), seguro: p[k], x0, w };
}

function ocrQueMancha(red, puntos, renglon, tinta, W, hondo = 0) {
  const entera = ocrMirar(red, puntos, renglon, tinta, W);
  if (hondo < 2 && entera.w > renglon.mayuscula * 0.85 && entera.seguro < 0.985) {
    const columnas = new Float32Array(entera.w);
    for (const p of puntos) columnas[p % W - entera.x0] += tinta[p];
    let corte = -1;
    for (let c = Math.floor(entera.w * 0.28); c <= entera.w * 0.72; c++) if (corte < 0 || columnas[c] < columnas[corte]) corte = c;
    const izquierda = puntos.filter(p => p % W - entera.x0 < corte), derecha = puntos.filter(p => p % W - entera.x0 >= corte);
    if (izquierda.length > 5 && derecha.length > 5) {
      const a = ocrQueMancha(red, izquierda, renglon, tinta, W, hondo + 1), b = ocrQueMancha(red, derecha, renglon, tinta, W, hondo + 1);
      if (Math.min(a.seguro, b.seguro) > Math.max(0.6, entera.seguro)) return { letra: a.letra + b.letra, seguro: Math.min(a.seguro, b.seguro) };
    }
  }
  return entera.seguro > 0.2 ? entera : { letra: '', seguro: entera.seguro };
}

async function textoDeImagen(archivo, avisar, maximo = 9e6) {
  const foto = await createImageBitmap(archivo);
  const e = Math.min(3, Math.sqrt(maximo / (foto.width * foto.height)));
  const lienzo = ocrLienzo(Math.round(foto.width * e), Math.round(foto.height * e));
  lienzo.fillStyle = '#fff';
  lienzo.fillRect(0, 0, lienzo.canvas.width, lienzo.canvas.height);
  lienzo.imageSmoothingQuality = 'high';
  lienzo.drawImage(foto, 0, 0, lienzo.canvas.width, lienzo.canvas.height);
  if (!redDeLetras) redDeLetras = await ocrEntrenar(avisar);
  avisar('Mirando la imagen…');
  await new Promise(r => setTimeout(r));
  const { manchas, tinta, W } = ocrManchas(lienzo.getImageData(0, 0, lienzo.canvas.width, lienzo.canvas.height));
  const cajas = [];
  if (manchas.length < 3) throw new Error('No encontré letras en la imagen.');
  const lineas = [];
  for (const r of ocrRenglones(manchas)) {
    r.altoImagen = lienzo.canvas.height;
    let linea = '', fin = null;
    for (const f of r.figuras) {
      f.puntos = f.puntos || f.partes.flatMap(function junta(p) { return p.puntos || p.partes.flatMap(junta); });
      const hueco = fin === null ? 0 : f.x0 - fin;
      if (hueco > r.mayuscula * 2.2) { lineas.push(linea); linea = ''; }
      else if (hueco > r.mayuscula * 0.3) linea += ' ';
      const letra = ocrQueMancha(redDeLetras, f.puntos, r, tinta, W).letra;
      cajas.push({ x: f.x0, y: lienzo.canvas.height - f.y1, w: f.x1 - f.x0, h: f.y1 - f.y0, letra });
      linea += letra;
      fin = Math.max(fin || 0, f.x1);
    }
    lineas.push(linea);
  }
  const texto = lineas.map(l => l.normalize('NFKC').split(' ').map(ocrCorregir).join(' ').trim()).filter(l => /[\p{L}\d]{2}/u.test(l)).join('\n');
  mostrarProceso('imagen', { original: lienzo.canvas, tinta, cajas, texto });
  if ((texto.match(/\p{L}/gu) || []).length < 8) throw new Error('No encontré texto legible en la imagen.');
  return texto;
}

async function leerDibujado(codigos, avisar) {
  if (!redDeLetras) redDeLetras = await ocrEntrenar(avisar);
  const vistas = new Map();
  let texto = '';
  for (let i = 0; i < codigos.length; i++) {
    avisar(`Reconociendo letras dibujadas: página ${i + 1} de ${codigos.length}`);
    await new Promise(r => setTimeout(r));
    texto += ocrTextoDePagina(redDeLetras, await codigos[i](), vistas) + '\n\n';
  }
  return texto;
}


const mostrarProceso = (tipo, datos) => { if (typeof verProceso === 'function') verProceso(tipo, datos); };

function quitarPredictor(datos, ancho, colores) {
  const fila = ancho * colores, filas = Math.floor(datos.length / (fila + 1));
  const salida = new Uint8Array(fila * filas);
  for (let y = 0; y < filas; y++) {
    const tipo = datos[y * (fila + 1)];
    for (let x = 0; x < fila; x++) {
      const i = y * fila + x;
      const a = x >= colores ? salida[i - colores] : 0, b = y ? salida[i - fila] : 0, c = x >= colores && y ? salida[i - fila - colores] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const suma = tipo === 1 ? a : tipo === 2 ? b : tipo === 3 ? (a + b) >> 1 : tipo === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      salida[i] = (datos[y * (fila + 1) + 1 + x] + suma) & 255;
    }
  }
  return salida;
}

async function abrirImagenPdf(obj, objetos, dic) {
  const d = obj.dic;
  const ancho = Number(valor(d, 'Width')), alto = Number(valor(d, 'Height'));
  const filtro = (/\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(d) || ['', ''])[1];
  try {
    if (/DCTDecode/.test(filtro)) {
      const datos = /FlateDecode/.test(filtro) ? await descomprimir(obj.flujo) : obj.flujo;
      return await createImageBitmap(new Blob([datos], { type: 'image/jpeg' }));
    }
    if (!/FlateDecode/.test(filtro) || Number(valor(d, 'BitsPerComponent')) !== 8) return null;
    let espacio = (/\/ColorSpace\s*(\[[^\]]*\]|\/\w+|\d+\s+\d+\s+R)/.exec(d) || ['', ''])[1];
    if (referencia(espacio) !== null) espacio = dic(espacio);
    const perfil = /ICCBased\s+(\d+)/.exec(espacio);
    const canales = /^\/?Indexed|\/Indexed/.test(espacio) ? 0 : perfil ? Number(valor((objetos.get(Number(perfil[1])) || {}).dic || '', 'N'))
      : /DeviceRGB/.test(espacio) ? 3 : /DeviceGray/.test(espacio) ? 1 : 0;
    if (canales !== 1 && canales !== 3) return null;
    let datos = await descomprimir(obj.flujo);
    if (/\/Predictor\s+1[0-5]/.test(d)) datos = quitarPredictor(datos, ancho, canales);
    if (datos.length < ancho * alto * canales) return null;
    const imagen = new ImageData(ancho, alto);
    for (let i = 0; i < ancho * alto; i++) {
      for (let c = 0; c < 3; c++) imagen.data[i * 4 + c] = datos[i * canales + (canales === 3 ? c : 0)];
      imagen.data[i * 4 + 3] = 255;
    }
    return await createImageBitmap(imagen);
  } catch { return null; }
}

async function textoDeImagenesPdf(objetos, paginas, dic) {
  const lista = [], vistas = new Set();
  const buscar = (recursos, pagina, hondo) => {
    for (const [, n] of dic(valor(dic(recursos), 'XObject')).matchAll(/\s(\d+)\s+\d+\s+R/g)) {
      const obj = objetos.get(Number(n));
      if (!obj || vistas.has(n)) continue;
      vistas.add(n);
      if (/\/Subtype\s*\/Form/.test(obj.dic) && hondo < 3) buscar(valor(obj.dic, 'Resources'), pagina, hondo + 1);
      else if (/\/Subtype\s*\/Image/.test(obj.dic) && obj.flujo && Number(valor(obj.dic, 'Width')) >= 220 && Number(valor(obj.dic, 'Height')) >= 60) lista.push({ obj, pagina });
    }
  };
  paginas.forEach((p, i) => buscar(p.recursos, i + 1, 0));
  const avisar = typeof avisoPdf === 'function' ? avisoPdf : () => {};
  let texto = '';
  for (const [i, { obj, pagina }] of lista.entries()) {
    avisar(`Mirando las imágenes del PDF: ${i + 1} de ${lista.length} (página ${pagina})`);
    await new Promise(r => setTimeout(r));
    const foto = await abrirImagenPdf(obj, objetos, dic);
    if (!foto) continue;
    mostrarProceso('imagenPdf', { foto, n: i + 1, total: lista.length, pagina });
    let visto = '';
    try { visto = await textoDeImagen(foto, avisar, 3e6); } catch { continue; }
    const buenas = visto.split('\n').filter(l => {
      const partes = l.split(' ').filter(Boolean);
      const palabras = partes.filter(p => /^[¿¡(]?\p{L}*[aeiouáéíóú]\p{L}*[.,:;?!)]?$/iu.test(p) && p.length > 1);
      return palabras.length >= 2 && palabras.length >= partes.length * 0.6;
    });
    if (buenas.length) texto += `\n\n${buenas.join('\n')}`;
  }
  return texto;
}
