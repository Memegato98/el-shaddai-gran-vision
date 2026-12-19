# El Shaddai Gran Visión — Especificación Técnica y Prompt para Antigravity

> **Uso:** Copia el bloque de la Sección 1 como tu primer mensaje en **Antigravity** y adjunta o referencia este documento completo como contexto del proyecto.

---

## 1. Prompt Inicial para Antigravity (Copiar y Pegar)

```text
Actúa como un Arquitecto de Software Senior y Desarrollador Full-Stack experto en Electron, React, TypeScript, WebGL/Canvas, Web Audio API, WebRTC y FFmpeg.

Vamos a construir desde cero "El Shaddai Gran Visión", un software de transmisión en vivo y proyección diseñado específicamente para iglesias, con arquitectura Web-first empaquetada para escritorio (Windows y Linux) mediante Electron.

Lee y sigue estrictamente la especificación adjunta (el-shaddai-antigravity-spec.md).

Tu objetivo en esta primera iteración (FASE 1) es:
1. Inicializar la estructura de monorepo con pnpm workspaces (apps/desktop, apps/web-studio, apps/mobile-cam, packages/database, packages/ui-kit, packages/video-engine, packages/audio-engine).
2. Configurar apps/desktop (Electron + TypeScript) y apps/web-studio (React 19 + Vite + Tailwind CSS) aplicando exactamente los tokens de diseño de la marca (#0B132B, #00A3FF, #00E5FF, #D4AF37).
3. Implementar packages/database con SQLite (better-sqlite3) ejecutando el esquema completo definido en este documento (Biblias, Himnario Inspirado AD El Salvador, Escenas, Lower Thirds, Destinos RTMP y Configuración), incluyendo datos semilla (seed) de prueba.
4. Construir el layout principal de la aplicación con el conmutador funcional entre "Modo Simplificado" (para voluntarios) y "Modo Técnico" (Modo Estudio con Preview/Program y panel de telemetría).
5. Dejar configurada la comunicación IPC segura entre Electron y React (preload.ts) para consultar SQLite y detectar monitores conectados (preparando el proyector independiente).

Comienza proponiendo el árbol de archivos exacto de la Fase 1 y ejecutando la creación del proyecto paso a paso. No omitas código ni uses placeholders genéricos en la lógica principal.
```

---

## 2. Resumen del Producto y Requerimientos Clave

**Nombre:** El Shaddai Gran Visión  
**Propósito:** Suite todo-en-uno para iglesias que unifica transmisión en vivo (YouTube, Facebook, Twitch), proyección independiente para el templo, gestión bíblica, himnario, cámaras móviles por QR y mezcla de audio avanzada.

### Funcionalidades Core
1. **Multistreaming RTMP:** Transmisión simultánea a YouTube, Facebook Live y Twitch mediante FFmpeg local con aceleración por hardware (NVENC, VAAPI, QuickSync) y *fallback* a CPU.
2. **Salida Dual Sincronizada (Proyector + Stream):**
   - **Proyector Independiente:** Ventana Electron sin bordes (*frameless fullscreen*) asignable a cualquier monitor secundario/proyector.
   - **Overlay en Transmisión:** Las mismas letras o versículos se renderizan simultáneamente como *Lower Third* transparente sobre las cámaras en vivo.
3. **Módulo de Biblias (Offline-First):** Búsqueda instantánea por libro, capítulo, versículo o palabra clave en SQLite local (RVR1960, NVI, TLA, etc.) + plantillas visuales personalizables.
4. **Himnario Inspirado (Asambleas de Dios, El Salvador):** Base de datos estructurada con búsqueda por número, título o letra, dividida en estrofas/coros optimizados para proyección, más importador masivo (JSON/CSV/OpenLyrics).
5. **Lower Thirds Dinámicos:** Plantillas animadas para presentar predicadores, músicos, anuncios, ofrendas con QR y comentarios/peticiones de oración.
6. **Navegador Web Integrado (YouTube Premium):** Módulo `WebView` / `BrowserView` en Electron con partición de sesión persistente para iniciar sesión en Google, buscar pistas/alabanzas sin anuncios y enviar video/audio directo a una escena o al proyector.
7. **Cámaras Móviles por QR / IP:** Servidor local WebRTC + generador de QR. Los celulares se conectan desde su navegador (PWA ligera en `apps/mobile-cam`) sin instalar apps, con luz *Tally* en pantalla.
8. **Motor de Audio Complejo:** Mezclador con Web Audio API (`AudioWorklets`): Ganancia, EQ paramétrico, Compresor, *Noise Gate*, *Ducking* automático (baja música al hablar el predicador) y *Sync Offset* (ms).
9. **Telemetría de Red y Sistema:** Monitor en vivo de FPS, cuadros perdidos (*dropped frames*), bitrate (kbps), latencia, CPU/GPU/RAM y estado de cámaras conectadas.
10. **Interfaz Dual:** Conmutador rápido entre **Modo Simplificado** (voluntarios) y **Modo Técnico** (operadores/ingenieros).

---

## 3. Identidad Visual y Design System

Todos los componentes en `packages/ui-kit` y `apps/web-studio` deben respetar estos tokens en `tailwind.config.ts`:

### Paleta de Colores
| Token | Nombre | Hex | Uso Principal |
| :--- | :--- | :--- | :--- |
| `bg-midnight` | Deep Midnight | `#0B132B` | Fondo principal de la app (Dark Mode nativo) |
| `accent-blue` | Electric Blue | `#00A3FF` | Botones primarios, estados activos, indicadores |
| `accent-cyan` | Radiant Cyan | `#00E5FF` | Brillos, ondas de audio, foco interactivo |
| `accent-gold` | Sacred Gold | `#D4AF37` | Destacados litúrgicos (Biblia, Himnario, badges) |
| `text-pure` | Pure White | `#FFFFFF` | Títulos y texto principal |
| `surface-gray` | Stream Gray | `#475569` | Bordes, paneles secundarios, texto deshabilitado |

### Tipografía
* **Primaria (UI y Títulos):** `Montserrat` (Bold/SemiBold) y `Inter` (Regular/Medium) para alta legibilidad en controles técnicos.
* **Secundaria (Display / Overlays):** `Syne` u `Outfit` para encabezados de marca y plantillas de *Lower Thirds*.

---

## 4. Arquitectura del Monorepo

```text
el-shaddai-gran-vision/
├── package.json                  # Scripts raíz y pnpm-workspace.yaml
├── apps/
│   ├── desktop/                  # Electron Main Process (FFmpeg, ventanas proyector, IPC, servidor LAN WebRTC)
│   ├── web-studio/               # Frontend React 19 + Vite + Tailwind (Modo Simplificado / Técnico)
│   └── mobile-cam/               # PWA ligera para celulares (captura WebRTC por QR/IP)
├── packages/
│   ├── database/                 # SQLite (better-sqlite3), migraciones y seeds
│   ├── ui-kit/                   # Componentes compartidos con tokens de marca
│   ├── video-engine/             # Compositor Canvas/WebGL2, transiciones, render de overlays
│   └── audio-engine/             # Web Audio API (Mixer, EQ, Compressor, Gate, Ducking)
└── docs/
    └── architecture.md
```

---

## 5. Esquema de Base de Datos SQLite (`packages/database/schema.sql`)

```sql
-- 1. Versiones de la Biblia
CREATE TABLE IF NOT EXISTS bibles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,        -- Ej: 'RVR1960', 'NVI'
    name TEXT NOT NULL,               -- Ej: 'Reina-Valera 1960'
    language TEXT DEFAULT 'es',
    is_default INTEGER DEFAULT 0
);

-- 2. Versículos Bíblicos
CREATE TABLE IF NOT EXISTS bible_verses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bible_id INTEGER NOT NULL,
    book_number INTEGER NOT NULL,     -- 1 a 66
    book_name TEXT NOT NULL,          -- Ej: 'Génesis', 'Juan'
    chapter INTEGER NOT NULL,
    verse INTEGER NOT NULL,
    text TEXT NOT NULL,
    FOREIGN KEY (bible_id) REFERENCES bibles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_bible_lookup ON bible_verses(bible_id, book_number, chapter, verse);

-- 3. Himnario Inspirado (Asambleas de Dios, El Salvador) y Coros
CREATE TABLE IF NOT EXISTS hymns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number INTEGER,                   -- Número oficial del himnario (NULL para coros sueltos)
    title TEXT NOT NULL,
    category TEXT DEFAULT 'Himnario Inspirado',
    author TEXT,
    musical_key TEXT,                 -- Tonalidad opcional para músicos (Ej: 'G', 'Dm')
    slides_json TEXT NOT NULL,        -- JSON array: [{"type": "verse|chorus", "label": "Estrofa 1", "lines": ["...", "..."]}]
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_hymn_number ON hymns(number);
CREATE INDEX IF NOT EXISTS idx_hymn_title ON hymns(title);

-- 4. Escenas de Transmisión
CREATE TABLE IF NOT EXISTS scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,               -- Ej: 'Alabanza Principal', 'Predicación', 'Inicio Culto'
    sort_order INTEGER DEFAULT 0,
    sources_json TEXT NOT NULL,       -- JSON con fuentes (cámaras, webview, imágenes, overlays) y coordenadas
    transition_type TEXT DEFAULT 'fade', -- 'cut', 'fade', 'stinger'
    transition_ms INTEGER DEFAULT 300
);

-- 5. Plantillas de Lower Thirds
CREATE TABLE IF NOT EXISTS lower_thirds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,              -- Ej: 'Pastor Juan Pérez'
    subtitle TEXT,                    -- Ej: 'Mensaje Principal'
    theme TEXT DEFAULT 'sacred-gold', -- Estilo visual
    config_json TEXT,                 -- Posición, colores, animación, QR opcional
    is_favorite INTEGER DEFAULT 0
);

-- 6. Destinos de Transmisión (Multistream)
CREATE TABLE IF NOT EXISTS stream_targets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT NOT NULL,           -- 'youtube', 'facebook', 'twitch', 'custom'
    name TEXT NOT NULL,
    rtmp_url TEXT NOT NULL,
    stream_key TEXT NOT NULL,         -- Almacenar cifrado en producción (Electron safeStorage)
    is_enabled INTEGER DEFAULT 1
);

-- 7. Configuración General y Perfiles de Red
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
```

---

## 6. Roadmap de Implementación

* **Fase 1 (Actual):** Monorepo, Electron + React + Tailwind (Design System), SQLite + Seeds, IPC seguro, Conmutador Modo Simplificado / Modo Técnico y detección de pantallas.
* **Fase 2:** Ventana de Proyector Independiente, Buscador de Biblias e Himnario Inspirado, Salida Dual (Proyector + Overlay Stream) y editor de Lower Thirds.
* **Fase 3:** Compositor WebGL/Canvas (Preview/Program), Transiciones, Navegador Web integrado (sesión persistente YouTube Premium) y Mezclador de Audio con `AudioWorklets`.
* **Fase 4:** Servidor WebRTC local + Generador QR + PWA `mobile-cam` + Dashboard de Telemetría (FPS, cuadros perdidos, bitrate, CPU/RAM).
* **Fase 5:** Integración FFmpeg Multistream (YouTube/Facebook/Twitch), aceleración por hardware (NVENC/VAAPI) y empaquetado `.exe` (Windows) y `.AppImage`/`.deb` (Linux).