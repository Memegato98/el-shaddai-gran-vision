# El Shaddai Gran Visión v2.0.0 (Nativo sobre OBS Studio)

Suite de transmisión en vivo y proyección para iglesias construida directamente sobre el motor nativo **OBS Studio `33.0.3` (C++/Qt6)** con el plugin integrado **`el-shaddai-studio`**.

- **Descarga Oficial Windows (x64):** [ElShaddaiGranVision-2.0.0-Setup-x64.exe](https://saul-brobot.duckdns.org/el-shaddai/ElShaddaiGranVision-2.0.0-Setup-x64.exe)
- **Página de Descarga:** [https://saul-brobot.duckdns.org/el-shaddai/](https://saul-brobot.duckdns.org/el-shaddai/)
- **Versión anterior (Electron):** etiqueta `v0.1.0-electron` en la rama `main`.

### Novedades de v2.0.0 (`v2-obs-native`)
- **Panel nativo `El Shaddai — Culto en Vivo` (5 pestañas):** `En Vivo` (Orden del Culto + Temporizador con tamaño y 6 posiciones), `Biblias` (62,195 versículos + editor independiente), `Himnario` (399 himnos + importador de letras), `Títulos / Avisos` (Lower Thirds con colores/animaciones, Cintillo/Ticker y Cola de Peticiones con QR público) y `QR / Red` (Cámara QR HTTPS `:4175` + Estilo visual).
- **Peticiones en cualquier red:** formulario público en `https://saul-brobot.duckdns.org/peticiones` sincronizado automáticamente con cabina.
- **Atajos de teclado nativos de OBS** y tema corporativo **El Shaddai Midnight** (`ElShaddai.ovt`).

---

## Funcionalidades Principales

1. **Multistreaming RTMP (FFmpeg + Hardware Acceleration):**
   - Transmisión simultánea a **YouTube Live**, **Facebook Live**, **Twitch** y destinos RTMP personalizados.
   - Detección automática de aceleración por hardware (**NVIDIA NVENC**, **Intel QuickSync**, **Linux VAAPI**) con *fallback* a CPU (`libx264`).
   - Cifrado de claves de transmisión mediante `Electron safeStorage`.
2. **Salida Dual Sincronizada (Proyector + Stream):**
   - **Proyector Independiente:** Ventana Electron sin bordes (*frameless fullscreen*) asignable a cualquier monitor o proyector secundario detectado automáticamente.
   - **Overlay en Transmisión:** Letras, versículos y *Lower Thirds* superpuestos simultáneamente en la salida de video.
3. **Módulo de Biblias (Offline-First):**
   - Base de datos SQLite local (`better-sqlite3`) con **RVR1960** (31,108 versículos) y **NVI** (31,087 versículos).
   - Búsqueda instantánea por referencia (`Juan 3:16`, `Salmos 23`) o palabra clave.
4. **Himnario y Coros:**
   - Base de datos estructurada por estrofas y coros (`slides_json`) lista para proyección paso a paso.
   - Búsqueda por número, título o letra e importador masivo desde JSON.
5. **Lower Thirds Dinámicos:**
   - Editor CRUD completo para presentar predicadores, ministerio de alabanza, anuncios, ofrendas y peticiones de oración con temas de marca (`Sacred Gold`, `Electric Blue`, `Radiant Cyan`).
6. **Navegador Web Integrado (YouTube Premium):**
   - Ventana con partición de sesión persistente (`persist:youtube-premium`) para mantener iniciada la sesión de Google y reproducir pistas o alabanzas sin anuncios.
7. **Cámaras Móviles por QR / WebRTC (`apps/mobile-cam`):**
   - Servidor local HTTP + señalización WebSocket (`ws`) en LAN con generador de código QR.
   - Los celulares se conectan desde su navegador como PWA ligera sin instalar apps, con luz **Tally** en pantalla (`STANDBY`, `PREVIEW`, `AL AIRE`).
8. **Motor de Audio (`packages/audio-engine`):**
   - Mezclador Web Audio API con `AudioWorklet` (`el-shaddai-noise-gate`): Ganancia (dB), Mute, EQ paramétrico de 3 bandas, Compresor, *Noise Gate*, **Ducking automático** y *Sync Offset* (ms).
9. **Interfaz Dual y Telemetría:**
   - **Modo Simplificado:** Pensado para voluntarios (escenas a 1 clic, búsqueda bíblica/himnario y control rápido de proyector).
   - **Modo Técnico:** Estilo estudio con **Preview / Program** en `<canvas>` (`@el-shaddai/video-engine`), transiciones (`Cut`, `Fade`, `Stinger Gold`), mezclador DSP y panel de telemetría (FPS, *dropped frames*, bitrate, CPU/RAM y cámaras conectadas).

---

## Arquitectura del Monorepo

```text
el-shaddai-gran-vision/
├── apps/
│   ├── desktop/        # Electron Main Process, IPC seguro, FFmpeg, servidor LAN WebRTC y electron-builder
│   ├── web-studio/     # Frontend React 19 + Vite + Tailwind CSS (Modo Simplificado / Técnico / Proyector)
│   └── mobile-cam/     # PWA ligera para cámaras móviles vía WebRTC con luz Tally
├── packages/
│   ├── database/       # Esquema SQLite (better-sqlite3), seeds e importadores de Biblias/Himnario
│   ├── ui-kit/         # Tokens de diseño compartidos
│   ├── video-engine/   # Compositor Canvas y motor de transiciones
│   └── audio-engine/   # Mezclador Web Audio API + AudioWorklet
└── docs/
    └── architecture.md
```

---

## Identidad Visual (Design System)

| Token | Color | Hex | Uso |
| :--- | :--- | :--- | :--- |
| `midnight` | Deep Midnight | `#0B132B` | Fondo principal Dark Mode |
| `accent-blue` | Electric Blue | `#00A3FF` | Botones primarios y estados activos |
| `accent-cyan` | Radiant Cyan | `#00E5FF` | Brillos, ondas de audio y foco |
| `accent-gold` | Sacred Gold | `#D4AF37` | Destacados litúrgicos (Biblia, Himnario, badges) |
| `text-pure` | Pure White | `#FFFFFF` | Títulos y texto principal |
| `surface-gray` | Stream Gray | `#475569` | Bordes y paneles secundarios |

---

## Instalación y Desarrollo

### Requisitos
- **Node.js** 20+ (probado con v24.22.0)
- **pnpm** 10+
- **FFmpeg** en el `PATH` del sistema (para multistreaming RTMP)

### Comandos principales
```powershell
# Instalar dependencias del monorepo
pnpm install

# Inicializar y poblar la base de datos SQLite de prueba
pnpm db:seed

# Ejecutar en modo desarrollo (Electron + Vite)
pnpm dev

# Ejecutar solo la vista previa web (http://localhost:5173)
pnpm dev:web

# Verificación de tipos y compilación completa
pnpm typecheck
pnpm build

# Generar instalador para Windows (.exe) o paquetes Linux (.AppImage / .deb)
pnpm package:win
pnpm package:linux
```

---

## Descarga del Instalador y Vista Web

- **Instalador Windows (64-bit, `.exe`):** [Descargar El Shaddai Gran Visión v0.1.0 Setup](https://saul-brobot.duckdns.org/el-shaddai/El-Shaddai-Gran-Vision-0.1.0-Setup.exe)
- **Vista Web Preview en Línea:** [https://saul-brobot.duckdns.org/el-shaddai/](https://saul-brobot.duckdns.org/el-shaddai/)
