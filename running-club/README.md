# RUNNING CLUB

Tu plataforma privada de running: entrena con GPS en directo, registra e importa actividades, analiza tu evolución y deja que un entrenador transparente adapte las sesiones a tu disponibilidad y tu recuperación.

**Stack:** React 18 · TypeScript · Tailwind CSS · Vite · Recharts · Leaflet · IndexedDB · Supabase (opcional) · PWA instalable.

---

## Puesta en marcha

```bash
cd running-club
npm install
npm run dev        # http://localhost:5173
```

Otros comandos:

| Comando | Qué hace |
|---|---|
| `npm run build` | Comprobación de tipos + build de producción en `dist/` |
| `npm run preview` | Sirve el build de producción |
| `npm test` | Tests unitarios (GPS, estadísticas, récords, entrenador, importación/exportación) |

Sin configurar nada, la app funciona en **modo dispositivo**: los datos se guardan en IndexedDB del navegador y se conservan al recargar o cerrar el navegador.

## Sincronización entre dispositivos (Supabase)

Para conservar tus actividades al cambiar de dispositivo, activa Supabase (plan gratuito suficiente):

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor → New query**, pega y ejecuta `supabase/schema.sql`. Crea las tablas con **Row Level Security**: cada usuario solo puede leer y escribir sus propias filas.
3. En **Project Settings → API**, copia la *Project URL* y la clave *anon public*.
4. Copia `.env.example` como `.env.local` y rellena:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
5. En **Authentication → URL Configuration**, añade la URL donde publiques la app (y `http://localhost:5173` para desarrollo) en *Redirect URLs*.
6. Reinicia `npm run dev` (o vuelve a hacer el build).

Notas:
- La clave *anon* es pública por diseño; la seguridad la da RLS. **Nunca** uses la clave `service_role` en el frontend. `.env.local` está en `.gitignore`.
- La sincronización es *offline-first*: todo se guarda primero en el dispositivo y se sube a la nube; si no hay conexión, los cambios esperan en una cola y se envían al recuperarla.
- Si ya usabas la app sin cuenta en ese dispositivo, al iniciar sesión esos datos se suben a tu cuenta automáticamente.
- Inicio de sesión con correo y contraseña o con enlace mágico por correo.

## Usarla en el móvil (GitHub Pages)

La carpeta `docs/` (en la raíz del repositorio) contiene la app ya compilada, lista para GitHub Pages:

1. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
2. Rama `claude/nifty-goodall-h965qe`, carpeta **`/docs`** → **Save**.
3. A los 1–2 minutos estará en `https://ivanperaltagarcia2010-rgb.github.io/mi-landing-page/`.
4. Ábrela en el móvil y usa **Añadir a pantalla de inicio** (Safari: botón Compartir; Chrome: menú ⋮).

Para actualizarla tras cambiar el código: `npm run build:pages` y sube los cambios.

## Publicar en otro sitio

`npm run build` genera una web estática en `dist/` que puedes subir a Netlify, Vercel, Cloudflare Pages o GitHub Pages (usa rutas con `#`, así que no necesita reglas de reescritura). Define las variables `VITE_SUPABASE_*` en el panel del hosting si usas sincronización.

**El GPS requiere HTTPS** (o `localhost`). En el móvil, abre la web y usa «Añadir a pantalla de inicio» para instalarla como app.

## Funcionalidades

| Sección | Contenido |
|---|---|
| **Inicio** | Saludo, fecha, resumen semanal (km, tiempo, sesiones, ritmo medio con comparación), tiempo corriendo vs. caminando, próximo entrenamiento recomendado, gráficos semanal y mensual, evolución del ritmo, actividades recientes |
| **Entrenar** | Sesión en directo con GPS: cronómetro, distancia, ritmo actual (últimos 30 s), ritmo medio, tiempo total, pausar/reanudar/finalizar, tramos corriendo/caminando en sesiones combinadas, mapa del recorrido, resumen automático con parciales |
| **Actividad** | Registro manual (fecha, hora, distancia, tiempo en movimiento y transcurrido, ritmo, parciales por km, desnivel ±, calorías estimadas opcionales, esfuerzo 1-10, sensaciones, molestias, notas), edición, eliminación, filtros, importación GPX/FIT, exportación CSV/JSON |
| **Mi evolución** | Totales, tiempo corriendo, ritmo medio histórico, récords (mejor km, 5 km, 10 km, mayor distancia, sesión más larga, desnivel), gráficos de volumen y ritmo, comparación semana/mes, historial; filtros por fechas y tipo |
| **Mi entrenador** | Recomendación diaria con pasos y razones, estado (recuperación, carga, constancia), escalera de base aeróbica, generación del plan semanal según disponibilidad |
| **Calendario** | Vista semana/mes, periodos escolar/vacaciones, crear/editar/eliminar sesiones, arrastrar para cambiar de día, marcar completada/omitida, días de descanso |
| **Recuperación** | Sueño, descanso, fatiga, pesadez de piernas, molestias, energía, dolor → índice de recuperación e historial |
| **Objetivos** | Objetivos medibles con progreso calculado de tus datos y logros tranquilos, sin competición |
| **Perfil** | Datos personales (guardado automático), nivel, semana de correr / estirar / descanso según tu nivel (escolar y vacaciones), periodos de vacaciones, unidades km/mi, tema claro/oscuro, animaciones, cuenta, copia de seguridad y borrado de datos |

### Cómo decide el entrenador (`src/lib/coach.ts`)

Es un motor de reglas transparente; cada recomendación muestra sus razones.

- **Dolor** registrado (en recuperación o en una actividad de los últimos 2 días) → no se corre.
- **Fatiga** (recuperación baja, poco sueño, piernas pesadas, carga de 7 días > 1,3–1,5× la media de 4 semanas, esfuerzo alto reciente, 4+ días seguidos) → paseo regenerativo o descanso. **Nunca** se sube intensidad con señales de fatiga.
- **Nivel**: se deduce del tramo continuo más largo y cómodo de las últimas 4 semanas, sobre una escalera de 15 escalones (caminar → carrera+caminata → carrera continua). Avanza un escalón solo tras dos sesiones cómodas (esfuerzo ≤ 6).
- **Volumen**: tope de ~10 % sobre la semana anterior; la sesión larga se construye desde tu nivel consolidado (+20 % o +10 min como máximo).
- **Disponibilidad**: nunca propone más minutos de los que tienes ese día; en periodo escolar centra el plan en el fin de semana; en vacaciones añade como mucho una sesión más que tu hábito reciente.
- Trabajo de calidad (progresivos suaves) solo para corredores regulares, frescos y constantes, como mucho una vez por semana.

### Datos reales, nunca inventados

Todas las cifras salen de tus actividades. Sin datos, las pantallas lo dicen («aparecerá cuando registres…»). El mejor 5 km solo existe si una actividad cubre de verdad 5 km con recorrido GPS, parciales o una distancia de 5 km exactos. Las calorías solo se calculan si das tu peso, y siempre se marcan como estimación.

## GPS en el navegador: limitaciones

- Los navegadores móviles **suspenden la geolocalización de las páginas en segundo plano o con la pantalla bloqueada**. La app pide mantener la pantalla encendida (Screen Wake Lock, compatible con Chrome/Android y Safari iOS 16.4+) y avisa si no está disponible.
- El cronómetro usa la hora real, así que siempre es exacto aunque el navegador ralentice la página. Si se pierde señal, el tramo sin puntos se une en línea recta (puede subestimar la distancia en curvas).
- Si se cierra o recarga la página durante una sesión, esta se recupera al volver.
- Se descartan lecturas con error > 35 m, saltos imposibles (> 43 km/h) y ruido de menos de unos metros.
- Para un seguimiento 100 % fiable con la pantalla apagada haría falta una app nativa (p. ej. envolviendo esta web con Capacitor y un plugin de localización en segundo plano). La arquitectura (`src/lib/live.ts`) está aislada para facilitarlo.

## Importar historial

En **Actividad → Importar** puedes subir varios `.gpx` o `.fit` a la vez (Strava: *Exportar GPX* en cada actividad o la exportación masiva de la cuenta; Garmin Connect: *Exportar original* → FIT). Los archivos se procesan en tu dispositivo; se detectan duplicados. Las actividades sin GPS (cinta) se añaden manualmente.

## Mapas

Los mapas usan teselas **CARTO Positron** sobre datos de OpenStreetMap, sin clave API (uso personal con atribución). Para otro proveedor, cambia `TILES` en `src/components/RouteMap.tsx`. Las miniaturas de las listas se dibujan en SVG sin conexión.

## Arquitectura

```
src/
├── lib/                 Lógica de dominio pura y testeada (sin React)
│   ├── types.ts         Modelo de datos (siempre en unidades métricas)
│   ├── geo.ts           Haversine, parciales, mejores esfuerzos, filtro GPS, desnivel
│   ├── stats.ts         Totales, series semanales/mensuales, récords, rachas, comparativas
│   ├── coach.ts         Motor del entrenador y generador de planes
│   ├── live.ts          Motor de la sesión en directo (GPS, cronómetro, wake lock, recuperación)
│   ├── goals.ts         Progreso de objetivos y logros
│   ├── importers.ts     GPX y FIT
│   ├── exporters.ts     CSV, copia JSON y validación de restauración
│   └── storage/         IndexedDB local + sincronización Supabase con cola offline
├── state/               Contextos React: datos, autenticación, avisos
├── components/          UI reutilizable, gráficos, mapa, formularios
└── pages/               Una pantalla por sección
supabase/schema.sql      Tablas + políticas RLS
```

## Privacidad

- Sin analítica ni rastreadores. Ningún dato sale de tu dispositivo salvo que actives Supabase (tu propio proyecto).
- La ubicación solo se lee durante una sesión activa.
- Puedes exportar o borrar todos tus datos desde **Perfil**.

Las recomendaciones del entrenador son orientativas y no sustituyen el consejo de un profesional sanitario.

## Guardado de datos

Cada cambio se guarda al momento en **dos sitios del navegador**: IndexedDB (principal, incluye las rutas GPS) y una copia espejo en localStorage (sin las rutas). Si IndexedDB se borra o falla, la app recupera los datos de la copia. Además pide al navegador almacenamiento persistente para que no los elimine por falta de espacio. En iPhone, la app instalada en la pantalla de inicio guarda sus datos aparte de Safari. Para cambiar de móvil, usa *Perfil › Exportar copia* o activa Supabase.

## Mapa

El mapa usa OpenStreetMap (teselas CARTO, con cambio automático a las de OpenStreetMap si no cargan). No es Google Maps y no necesita clave API. Al dar permiso de ubicación verás un punto rojo con un círculo de precisión. Si el círculo es muy grande en iPhone, activa *Ubicación exacta* para Safari.
