# Red neuronal en JavaScript

Conjunto de redes neuronales escritas en JavaScript, sin librerías, que corren en el navegador. Un servidor local en PowerShell guarda la memoria en `memoria.json`.

La finalidad del proyecto es aprender cómo funcionan las redes neuronales.

Empieza sin conocimiento previo. Lo que sabe sale de los textos, PDFs, imágenes y fotos que se le cargan y de la conversación.

![Chat](imagenes/01-chat.png)
![Respuesta paso a paso](imagenes/11-chat-respuesta.png)
![Red neuronal](imagenes/02-red-neuronal.webp)
![Aprende a sumar](imagenes/04-aprende-a-sumar.png)
![Aprende a deducir](imagenes/05-aprende-a-deducir.png)
![Mapa de palabras](imagenes/07-mapa-de-palabras.webp)
![Cargar fotos y documentos](imagenes/10-cargar-fotos.webp)
![Autoaprendizaje](imagenes/08-autoaprendizaje.png)

## Redes

Todas usan retropropagación implementada a mano. Cada una vive en su propio archivo.

### Red de letras (`red.js`)

Escribe la respuesta una letra a la vez.

- Entrada: la pregunta resumida en 48 casillas (pares de letras repartidos por hash y normalizados), las últimas 10 letras escritas (cada letra es un vector de 3 números) y la posición dentro de la respuesta codificada con seis periodos (8, 20, 50, 125, 320 y 800).
- Capa oculta con activación `tanh`. Nace con 16 neuronas y crece cuando se satura, sin borrar lo aprendido. También puede podar neuronas que no aportan.
- Salida: `softmax` sobre las letras conocidas más un símbolo de fin. Pérdida: `-log(p)` de la letra correcta.
- Los pesos se guardan como `Float32` en base64.

### Suma (`aprende.js`)

Aprende a sumar números de 0 a 20 con 48 neuronas ocultas. Cada número entra como un montón de fichas encendidas y la salida son 40 fichas que indican hasta dónde llega el resultado. Una de cada cinco sumas se aparta como examen y nunca se estudia.

### Deducción (`deducir.js`)

Tres tareas: ordenar (`A > B`, `B > C`, ¿`A > C`?), cadenas largas y pertenencia con palabras inventadas. La entrada es la tabla de relaciones más los dos nombres de la pregunta, con capas `[entrada, 64, 64, 1]`. Las ocultas usan ReLU con fuga y la salida es sigmoide. Se evalúa con casos que no estudió, y con casos donde ningún dato une directamente las dos cosas preguntadas.

### Vectores de palabras (`vectores.js`)

Skip-gram con muestreo negativo (un vecino real y cuatro inventados por paso). Cada palabra tiene 48 números, más los de sus trozos de 3 a 5 letras repartidos en 12.000 cajones por hash FNV-1a, por lo que `programa` y `programacion` quedan cerca. Al guardarlos se reduce cada número a un byte.

### Mapa de palabras (`palabras.js`)

Cuenta qué palabras aparecen juntas en la misma frase, normaliza esa fuerza, agrupa por votación entre vecinas y las acomoda con una simulación física de 250 pasos. Dibuja hasta 80 palabras.

### Intención (`intencion.js`)

Clasifica qué pide un mensaje (definición, ejemplo, utilidad, saludo, corrección, etc.). La entrada son 256 rasgos de hash (palabras, pares de palabras y trozos de 3 letras), con 32 neuronas ocultas. Se entrena con las frases de `PRACTICA`, también con errores de tecleo introducidos a propósito.

### Fotos (`imagenes.js`)

Cada foto se reduce a 20×20 puntos de color y se le agrega un mapa de bordes. La red tiene 96 neuronas ocultas. Durante el entrenamiento se usan variaciones de cada foto (desplazada, volteada, con otra luz).

### Lector de PDF y OCR (`pdftexto.js`)

Lee la estructura del PDF, descomprime con `DecompressionStream` y descifra PDF sin contraseña (MD5 y RC4 implementados a mano, AES con `crypto.subtle`). Para PDF y capturas donde las letras son dibujos, separa la tinta del fondo, agrupa los puntos en figuras y las reconoce con una red de 16×16 puntos más 8 rasgos de posición y 128 neuronas ocultas. Esa red se entrena con las fuentes instaladas en el sistema.

### Razonamiento con reglas (`razon.js`)

No es una red. Guarda hechos del tipo sujeto, relación y objeto, y aplica dos reglas: si A es un B y B es un C, entonces A es un C; y si A es un B y B tiene o puede algo, A también.

## Aprendizaje

`autoaprender.js` corre un ciclo cada 90 segundos: entrena con hasta 10 preguntas nuevas, repasa 6 viejas y se examina con 6 apartadas que no estudió en ese ciclo, con un máximo de 2.500 pasos. Las valoraciones del usuario (acierto o rechazo) y las correcciones se guardan y se priorizan en los repasos.

Las respuestas largas o con código no pasan por la red de letras: se contestan desde la memoria para conservar la indentación. La red decide cuál conviene.

`buscar.js` encuentra frases por coincidencia de palabras (las raras pesan más), corrige errores de tecleo de una letra y consulta Wikipedia, Wiktionary y DuckDuckGo cuando no encuentra nada en la memoria. A internet sale solo el tema buscado.

## Servidor (`servidor.ps1`)

Escucha en el puerto 8766 y atiende solo a la computadora local.

| Ruta | Función |
|---|---|
| `GET /memoria`, `POST /memoria` | Lee y guarda `memoria.json`. Escribe primero en un temporal, deja `memoria.respaldo.json` y une las fotos con las que ya había |
| `GET /libros`, `POST /libro` | Lista y guarda documentos en `libros/` |
| `POST /diario` | Agrega una línea a `diario.txt` |
| `GET /proxy` | Pide páginas a otros sitios por la página, que el navegador no puede por CORS |

`entrenar_fotos.ps1` entrena la red de fotos durante un tiempo fijo, sin la página abierta, usando esas mismas rutas.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html`, `estilo.css` | Página y estilos |
| `vista.js` | Interfaz y conversación |
| `visual.js` | Visualización y manejo de fotos |
| `datos.js` | Datos de ejemplo |
| `servidor.ps1`, `iniciar.bat` | Servidor y arranque |

## Ejecutar

Requiere Windows, PowerShell y un navegador.

1. Ejecuta `iniciar.bat`.
2. Abre `http://localhost:8766`.

Algunas rutas en el código apuntan a `C:\IA\`.

## Archivos que genera

`memoria.json`, `memoria.respaldo.json`, `diario.txt` y la carpeta `libros`.

## Licencia

MIT
