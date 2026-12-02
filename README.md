# Baqueira Beret en 3D

Mapa 3D no oficial de pistas, remontes, sitios para comer y webcams de Baqueira Beret (Val d'Aran), con Baqueira 1500 como punto de partida. Es una web estática: el mapa no necesita servidor ni base de datos. La función opcional «Amigos» usa Firebase (plan gratuito).

## Usarlo en local

Hace falta [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run dev
```

Se abre en `http://localhost:5184`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests |
| `npm run build` | Genera la web en `dist/`, lista para subir a cualquier alojamiento estático |
| `npm run data` | Vuelve a descargar relieve, ortofoto y trazados, y regenera `public/data/` |
| `npm run data:build` | Regenera solo `map.json` (por ejemplo, tras editar las webcams) |
| `npm run emulators` | Emuladores locales de Firebase para probar «Amigos» (abre la app con `?emulador`) |

Los datos ya están incluidos en `public/data/`, así que no hace falta descargarlos para usar el mapa.

## Publicación

Cada cambio en la rama `main` se publica solo en GitHub Pages mediante `.github/workflows/pages.yml`.

## Amigos (grupo privado)

Cada persona entra con su cuenta de Google, crea un grupo o se une con un código (o con el enlace `?grupo=CÓDIGO`) y decide si comparte su posición. Mientras comparte y está dentro del mapa, su posición se envía al grupo. El grupo ve la última posición hasta medianoche o hasta que deje de compartir. Con la app cerrada o la pantalla bloqueada no se actualiza: es una web, no una app nativa.

Cada persona elige su nombre y su avatar («Editar» en el panel). La foto se recorta y reduce en el propio móvil a 128 px y se guarda en la base de datos (unos 3–8 KB): el plan gratuito de Firebase no incluye almacenamiento de archivos.

El **punto de quedada** del grupo (`MEETING_POINT` en `src/site.js`, ahora el Moët Winter Lounge) se destaca siempre en el mapa y en el panel, que indica quién está allí.

Usa el proyecto de Firebase `mapas-esqui-3d` (plan Spark, gratuito). Para montarlo de cero:

1. En [console.firebase.google.com](https://console.firebase.google.com) crea un proyecto (Google Analytics no hace falta).
2. **Authentication → Método de inicio de sesión → Google**: actívalo.
3. **Authentication → Configuración → Dominios autorizados**: añade `juanmber.github.io`.
4. **Realtime Database → Crear base de datos** (ubicación europea, modo bloqueado). En la pestaña **Reglas**, pega el contenido de `database.rules.json` y publica. **Cada vez que cambie ese fichero hay que volver a publicarlo en la consola**, antes de publicar la web.
5. **Configuración del proyecto → Tus apps → Web (`</>`)**: registra una app y copia el objeto `firebaseConfig` en `src/net/firebase-config.js` (`FIREBASE_CONFIG`). Son identificadores públicos; la protección la dan las reglas.

**Solo los administradores crean grupos**; los demás entran con un enlace de invitación. Los administradores se añaden a mano en la consola: **Realtime Database → Datos**, nodo `admins` con una entrada `<UID>: true` (el UID está en **Authentication → Usuarios**). La app no puede escribir en `admins`.

Mientras `FIREBASE_CONFIG` sea `null`, el botón «Amigos» no aparece. El plan gratuito admite 100 conexiones simultáneas.

## Webcams

La lista está en `scripts/webcams.json`. Para añadir o corregir una, edita el fichero y lanza `npm run data:build`. Las posiciones son aproximadas.

## Datos en vivo

Al abrirse, la web consulta desde el navegador el tiempo de Open-Meteo (gratuito, sin claves) para los puntos de `src/site.js` (`WEATHER_SITES`), y lo refresca cada 10 minutos. Si no responde, el mapa sigue funcionando sin ese dato.

El estado de pistas y remontes en vivo no está disponible: open-piste, la fuente que usa Valtho 3D, no cubre Baqueira Beret (`LIVE_RESORTS` está vacío).

## Fuentes de datos

- Relieve (MDT05) y ortofoto (PNOA): © Instituto Geográfico Nacional de España, CC BY 4.0 (scne.es).
- Pistas, remontes y sitios para comer: © colaboradores de OpenStreetMap, licencia ODbL.
- Webcams: enlaces e imágenes de Baqueira Beret y Roundshot.
- Tiempo: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, uso no comercial.

El sector de cada pista se asigna con una regla geométrica aproximada, no con el límite oficial. No usar para tomar decisiones de seguridad en montaña.
