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
