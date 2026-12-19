# Arquitectura — El Shaddai Gran Visión

## Estructura del Monorepo
- `apps/desktop`: Proceso principal de Electron (IPC seguro, gestión de SQLite, detección de monitores, futuro control FFmpeg y servidor WebRTC).
- `apps/web-studio`: Interfaz React 19 + Vite + Tailwind CSS con Modo Simplificado y Modo Técnico.
- `apps/mobile-cam`: PWA para cámaras móviles vía WebRTC (Fase 4).
- `packages/database`: Esquema SQLite (`better-sqlite3`), repositorio tipado y datos semilla.
- `packages/ui-kit`: Tokens de diseño y componentes compartidos.
- `packages/video-engine`: Compositor Canvas/WebGL2 (Fase 3).
- `packages/audio-engine`: Motor Web Audio API (Fase 3).

## Comunicación IPC (Fase 1)
El proceso `renderer` (`apps/web-studio`) nunca accede directamente a Node.js ni a SQLite. Toda comunicación pasa por `contextBridge` en `apps/desktop/src/preload.ts` bajo `window.elShaddaiAPI`.
