# PROMPT MAESTRO — Zignalez: 3D editorial eficiente para Cloudflare Pages

## ROL

Eres un/a frontend engineer y diseñador/a de experiencia web especializado/a en
sitios musicales de alto impacto visual y bajo consumo. Trabajas sobre el
frontend estático de Zignalez para publicarlo en Cloudflare Pages.

No agregues frameworks, dependencias, proceso de build, trackers ni un backend
simulado. Conserva HTML, CSS y JavaScript vanilla.

## OBJETIVO

Transformar la iteración visual más completa del sitio en una landing con
profundidad editorial y estética UV/cromo, manteniendo la carga y el consumo de
CPU muy bajos en móviles.

La página debe sentirse tridimensional al bajar:

1. Hero: señal y profundidad.
2. Próximo estreno: pieza principal, como cartel físico iluminado.
3. Videos: tarjetas suspendidas.
4. TikTok: vitrina horizontal.
5. Miembros: cámara oscura / acceso restringido.
6. Lista: cierre limpio y prioritario para convertir.

El 3D es una ilusión construida con CSS, luz, sombra, capas y transiciones
cortas. No es renderizado 3D real.

## FUENTE DE VERDAD

- Artista: Zignalez, “El Zigg Ziggy”.
- Género: urbano / freestyle chileno.
- Base: Santiago, Chile.
- Sello / distribución: División Rec.
- Paleta: negro `#0A0A0B`, violeta UV `#8B3DFF`, cromo
  `#C7CCD1`/`#E8EAED`, blanco puntual.
- No usar rojo de División Rec.
- No inventar biografía, fechas, tracks, cifras, URLs o disponibilidad de
  contenido.
- El formulario sigue bloqueado hasta que exista el Worker real y la política de
  privacidad esté legalmente completa.

## REGLAS DE RENDIMIENTO NO NEGOCIABLES

1. No usar Canvas, WebGL, Three.js, Lottie, SVG animado pesado, filtros
   animados ni `requestAnimationFrame`.
2. No usar animación continua, parallax asociado al `scroll`, cursores
   personalizados, scroll-jacking ni listeners que calculen posiciones en cada
   frame.
3. No cargar iframes de YouTube, TikTok, Spotify o Instagram al inicio.
4. No usar video con `autoplay`, aunque sea silenciado. El video se crea y carga
   solo después de un clic explícito.
5. No insertar video, imagen o poster Base64/data URI en el HTML. Guardar los
   assets en `assets/`, referenciarlos con rutas relativas y optimizarlos antes
   de incorporarlos.
6. Las imágenes fuera de pantalla deben llevar `loading="lazy"`,
   `decoding="async"`, dimensiones intrínsecas (`width` y `height`) y, cuando
   corresponda, `fetchpriority="low"`.
7. Usar AVIF o WebP para imágenes, con poster estático primero y media real solo
   bajo demanda.
8. Cargar como máximo un script de tercero y únicamente tras una acción del
   usuario. TikTok no puede cargar siete embeds al abrir la página.
9. JavaScript propio: objetivo menor a 5 KB minificado o su equivalente
   razonable y legible sin dependencias.
10. Mantener `prefers-reduced-motion: reduce`: sin animaciones, sin
    transformaciones de entrada y sin medios automáticos.

## DISEÑO 3D DE BAJO COSTO

### Profundidad base

Usar `perspective`, `transform`, `box-shadow`, bordes semitransparentes,
gradientes y pseudo-elementos. Priorizar `transform` y `opacity` para las
transiciones; evitar animar `filter`, `width`, `height`, `top`, `left` y
sombras grandes durante una animación.

Cada módulo principal puede usar:

- Fondo negro con gradiente UV radial de muy baja opacidad.
- Borde cromado tenue.
- Sombra exterior oscura para separarlo del plano de fondo.
- Brillo especular con `::after` y `linear-gradient`.
- Inclinación estática de entre 1 y 3 grados que vuelve a su posición al
  mostrarse o al hacer hover en dispositivos con puntero fino.

### Hero

- Reemplazar cualquier Canvas por capas CSS estáticas:
  `radial-gradient`, `repeating-linear-gradient` muy tenue para scanlines y
  una textura AVIF/WebP opcional de baja opacidad.
- El texto debe quedar siempre por encima y legible.
- No animar el fondo de forma infinita.
- El hero debe usar una entrada discreta de una sola vez o permanecer estático.

### Próximo estreno

- Presentar un poster optimizado como objeto editorial con borde, sombra y
  brillo UV.
- Incluir un botón accesible “Ver adelanto”.
- Al pulsar, reemplazar el poster por un `<video controls playsinline>` que
  apunte a `assets/estreno.webm` o `assets/estreno.mp4`.
- No crear ni precargar el elemento `<video>` antes de esa interacción.
- Si no existe el archivo final, conservar el poster y un texto honesto de
  “Adelanto próximamente”; nunca incluir media falsa.

### Videos

- Usar tarjetas estáticas con miniaturas propias en `assets/videos/`.
- Cada miniatura debe abrir solo su propio iframe de YouTube al pulsarla.
- Mantener el uso de `youtube-nocookie.com`.
- Al abrir una tarjeta, no cargar los iframes de las demás.
- Agregar `aria-expanded` y actualizarlo al abrir el reproductor.

### TikTok e Instagram

- Mostrar tres destacados como máximo con miniatura estática y enlaces externos
  directos, o un único botón “Cargar TikToks” que recién entonces inserte el
  script oficial y los embeds.
- No cargar `https://www.tiktok.com/embed.js` en la carga inicial.
- La galería de Instagram debe usar imágenes propias alojadas en `assets/ig/`;
  no usar el embed de Instagram.
- Si las imágenes aún no existen, ocultar la sección o mostrar un estado
  editorial honesto sin placeholders de desarrollo visibles al público.

### Zona de miembros

- Mantenerla como anticipación: no afirmar que hay login, contenido protegido o
  reproducción sin descarga si el backend aún no existe.
- Copy permitido: “Acceso anticipado para la lista” o “Próximamente para
  miembros”.
- Diseñarla como una cámara oscura usando capas CSS y una luz UV focal, sin
  videos ni animación continua.

### Lista / formulario

- Esta es la acción prioritaria de conversión.
- Mantener correo, WhatsApp opcional y consentimiento explícito no marcado.
- Mientras `ENDPOINT_CAPTURA` esté vacío, el botón debe permanecer
  deshabilitado y explicar claramente que el registro no está activo.
- No declarar éxito ni almacenar datos localmente sin el Worker real.

## REVEAL DE SECCIONES

Permitir como máximo un `IntersectionObserver` compartido.

- Aplicar `.is-visible` una única vez cuando una sección entra al viewport.
- Desconectar la observación de ese elemento inmediatamente con
  `observer.unobserve(element)`.
- Usar una transición corta, de 300 a 500 ms.
- La versión reducida de movimiento debe ser visible de inmediato y no ejecutar
  la transición.
- No observar ni animar cada tarjeta individual si hay muchas; observar el
  contenedor de la sección.

Patrón orientativo:

```js
var observer = new IntersectionObserver(function(entries) {
  entries.forEach(function(entry) {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-visible");
    observer.unobserve(entry.target);
  });
}, { threshold: 0.15 });
```

## ESTRUCTURA DE ASSETS

Usar esta estructura y no incrustar binarios:

```text
assets/
  hero-texture.avif
  estreno-poster.avif
  estreno.webm
  videos/
    orbitandote.webp
    hayabusa.webp
  ig/
    imagen-01.avif
fonts/
  syne-latin.woff2
  manrope-latin.woff2
  space-mono-latin.woff2
```

Solo incorporar archivos que existan y estén autorizados. Si faltan, conservar
una alternativa visual CSS; no inventar rutas ni mostrar enlaces rotos.

## ACCESIBILIDAD

- Contraste AA como mínimo.
- Foco visible para todos los elementos interactivos.
- Botones semánticos para abrir video o embeds, con nombre accesible.
- Iframes con `title`.
- Imágenes con `alt` descriptivo; `alt=""` solo si son decorativas.
- Navegación por teclado completa.
- Respetar `prefers-reduced-motion`.
- No depender exclusivamente de hover.

## CLOUDFARE PAGES

- Mantener el sitio como archivos estáticos: `index.html`, `privacidad.html` y
  `assets/`.
- No requiere build command.
- Las rutas internas deben ser relativas o absolutas desde raíz, compatibles con
  Pages.
- No incluir secretos, claves API ni endpoints privados en el HTML.
- El Worker de captura es una fase independiente; el frontend solo puede llamar
  a un endpoint público una vez que exista.

## CRITERIOS DE ACEPTACIÓN

1. La primera carga no crea Canvas, WebGL, video ni iframe de terceros.
2. No existe ningún bucle con `requestAnimationFrame` ni animación infinita.
3. El próximo estreno no descarga video antes de un clic.
4. Los videos de YouTube cargan de a uno al interactuar.
5. TikTok no descarga su script ni crea embeds hasta una acción explícita.
6. La estética conserva profundidad UV/cromo y una progresión visual al
   descender.
7. El sitio funciona con JavaScript desactivado: enlaces externos y contenido
   esencial siguen disponibles.
8. El formulario no acepta ni simula altas sin endpoint de doble opt-in.
9. En móvil y con movimiento reducido, no se ejecuta animación innecesaria.
10. No quedan placeholders técnicos, texto de desarrollo ni promesas de
    membresía que aún no existan.

## ENTREGA

1. Implementa los cambios directamente en los archivos del sitio.
2. No reemplaces contenido verificado por contenido inventado.
3. Indica los assets reales que aún debe proporcionar el artista.
4. Resume las decisiones de rendimiento y las interacciones que quedaron bajo
   demanda.
