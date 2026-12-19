import path from 'node:path';
import type Database from 'better-sqlite3';
import type { HymnSlide, SceneSource } from './types';
import {
  importHimnarioInspiradoFromFile,
  importHymnsFromDirectory,
  importNviFromFile,
  importRvr1960FromFile,
} from './import-datasets';

interface SeedVerse {
  bibleCode: string;
  bookNumber: number;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

interface SeedHymn {
  number: number | null;
  title: string;
  category: string;
  author: string | null;
  musical_key: string | null;
  slides: HymnSlide[];
}

interface SeedScene {
  name: string;
  sort_order: number;
  transition_type: 'cut' | 'fade' | 'stinger';
  transition_ms: number;
  sources: SceneSource[];
}

const SEED_VERSES: SeedVerse[] = [
  {
    bibleCode: 'RVR1960',
    bookNumber: 1,
    bookName: 'Génesis',
    chapter: 1,
    verse: 1,
    text: 'En el principio creó Dios los cielos y la tierra.',
  },
  {
    bibleCode: 'RVR1960',
    bookNumber: 19,
    bookName: 'Salmos',
    chapter: 23,
    verse: 1,
    text: 'Jehová es mi pastor; nada me faltará.',
  },
  {
    bibleCode: 'RVR1960',
    bookNumber: 19,
    bookName: 'Salmos',
    chapter: 23,
    verse: 2,
    text: 'En lugares de delicados pastos me hará descansar; junto a aguas de reposo me pastoreará.',
  },
  {
    bibleCode: 'RVR1960',
    bookNumber: 19,
    bookName: 'Salmos',
    chapter: 23,
    verse: 3,
    text: 'Confortará mi alma; me guiará por sendas de justicia por amor de su nombre.',
  },
  {
    bibleCode: 'RVR1960',
    bookNumber: 24,
    bookName: 'Jeremías',
    chapter: 29,
    verse: 11,
    text: 'Porque yo sé los pensamientos que tengo acerca de vosotros, dice Jehová, pensamientos de paz, y no de mal, para daros el fin que esperáis.',
  },
  {
    bibleCode: 'RVR1960',
    bookNumber: 43,
    bookName: 'Juan',
    chapter: 3,
    verse: 16,
    text: 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.',
  },
  {
    bibleCode: 'RVR1960',
    bookNumber: 50,
    bookName: 'Filipenses',
    chapter: 4,
    verse: 13,
    text: 'Todo lo puedo en Cristo que me fortalece.',
  },
  {
    bibleCode: 'NVI',
    bookNumber: 43,
    bookName: 'Juan',
    chapter: 3,
    verse: 16,
    text: 'Porque tanto amó Dios al mundo que dio a su Hijo unigénito, para que todo el que cree en él no se pierda, sino que tenga vida eterna.',
  },
  {
    bibleCode: 'NVI',
    bookNumber: 19,
    bookName: 'Salmos',
    chapter: 23,
    verse: 1,
    text: 'El Señor es mi pastor, nada me falta.',
  },
];

const SEED_HYMNS: SeedHymn[] = [
  {
    number: 1,
    title: 'Oh Padre, Eterno Dios',
    category: 'Himnario Inspirado',
    author: 'Himnario Inspirado AD El Salvador',
    musical_key: 'G',
    slides: [
      {
        type: 'verse',
        label: 'Estrofa 1',
        lines: [
          'Oh Padre, eterno Dios, alzamos nuestra voz',
          'En gratitud por tu bondad y tu gran amor,',
          'Que diste a tu Hijo en la cruz por redimirnos hoy.',
        ],
      },
      {
        type: 'chorus',
        label: 'Coro',
        lines: [
          '¡Gloria a Dios en las alturas, gloria y loor!',
          'Cantemos todos juntos al Salvador.',
        ],
      },
    ],
  },
  {
    number: 15,
    title: 'Cuán Grande Es Él',
    category: 'Himnario Inspirado',
    author: 'Carl Boberg / Stuart K. Hine',
    musical_key: 'A',
    slides: [
      {
        type: 'verse',
        label: 'Estrofa 1',
        lines: [
          'Señor, mi Dios, al contemplar los cielos,',
          'El firmamento y las estrellas mil,',
          'Al oír tu voz en los potentes truenos',
          'Y ver brillar el sol en su cenit:',
        ],
      },
      {
        type: 'chorus',
        label: 'Coro',
        lines: [
          'Mi corazón entona la canción:',
          '¡Cuán grande es Él! ¡Cuán grande es Él!',
          'Mi corazón entona la canción:',
          '¡Cuán grande es Él! ¡Cuán grande es Él!',
        ],
      },
    ],
  },
  {
    number: 42,
    title: 'Grande Es Tu Fidelidad',
    category: 'Himnario Inspirado',
    author: 'Thomas O. Chisholm',
    musical_key: 'D',
    slides: [
      {
        type: 'verse',
        label: 'Estrofa 1',
        lines: [
          'Oh Dios eterno, tu misericordia',
          'Ni una sombra de duda tendrá;',
          'Tu compasión y bondad nunca fallan',
          'Y por los siglos el mismo serás.',
        ],
      },
      {
        type: 'chorus',
        label: 'Coro',
        lines: [
          '¡Oh, tu fidelidad! ¡Oh, tu fidelidad!',
          'Cada momento la veo en mí.',
          'Nada me falta, pues todo provees;',
          '¡Grande, Señor, es tu fidelidad!',
        ],
      },
    ],
  },
  {
    number: null,
    title: 'Espíritu de Dios, Llena Mi Vida',
    category: 'Coros de Adoración',
    author: 'Tradicional',
    musical_key: 'Em',
    slides: [
      {
        type: 'chorus',
        label: 'Coro',
        lines: [
          'Espíritu de Dios, llena mi vida,',
          'Llena mi alma, llena mi ser.',
          'Llénanos, llénanos con tu presencia,',
          'Con tu poder, con tu amor.',
        ],
      },
    ],
  },
];

const SEED_SCENES: SeedScene[] = [
  {
    name: 'Inicio Culto',
    sort_order: 1,
    transition_type: 'fade',
    transition_ms: 500,
    sources: [
      {
        id: 'bg-welcome',
        type: 'image',
        label: 'Fondo Bienvenida El Shaddai',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        visible: true,
      },
      {
        id: 'overlay-countdown',
        type: 'overlay',
        label: 'Cuenta Regresiva & Horario',
        x: 120,
        y: 820,
        width: 1680,
        height: 180,
        visible: true,
      },
    ],
  },
  {
    name: 'Alabanza Principal',
    sort_order: 2,
    transition_type: 'fade',
    transition_ms: 300,
    sources: [
      {
        id: 'cam-altar',
        type: 'camera',
        label: 'Cámara Principal Altar',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        visible: true,
      },
      {
        id: 'overlay-lyrics',
        type: 'overlay',
        label: 'Overlay Himnario / Coros',
        x: 160,
        y: 840,
        width: 1600,
        height: 180,
        visible: true,
      },
    ],
  },
  {
    name: 'Predicación',
    sort_order: 3,
    transition_type: 'fade',
    transition_ms: 350,
    sources: [
      {
        id: 'cam-pulpit',
        type: 'camera',
        label: 'Cámara Púlpito HD',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        visible: true,
      },
      {
        id: 'overlay-bible',
        type: 'overlay',
        label: 'Lower Third Bíblico',
        x: 120,
        y: 830,
        width: 1680,
        height: 190,
        visible: true,
      },
    ],
  },
  {
    name: 'Ofrendas y Anuncios',
    sort_order: 4,
    transition_type: 'cut',
    transition_ms: 0,
    sources: [
      {
        id: 'cam-wide',
        type: 'camera',
        label: 'Cámara Panorámica Templo',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        visible: true,
      },
      {
        id: 'overlay-qr',
        type: 'overlay',
        label: 'Tarjeta Ofrendas QR',
        x: 1380,
        y: 120,
        width: 440,
        height: 520,
        visible: true,
      },
    ],
  },
];

export function seedDatabase(db: Database.Database): void {
  const bibleCount = db.prepare('SELECT COUNT(*) as count FROM bibles').get() as { count: number };

  const runSeed = db.transaction(() => {
    if (bibleCount.count === 0) {
      const insertBible = db.prepare(
        'INSERT INTO bibles (code, name, language, is_default) VALUES (?, ?, ?, ?)'
      );
      const rvrInfo = insertBible.run('RVR1960', 'Reina-Valera 1960', 'es', 1);
      const nviInfo = insertBible.run('NVI', 'Nueva Versión Internacional', 'es', 0);

      const bibleIds: Record<string, number> = {
        RVR1960: Number(rvrInfo.lastInsertRowid),
        NVI: Number(nviInfo.lastInsertRowid),
      };

      const insertVerse = db.prepare(
        'INSERT INTO bible_verses (bible_id, book_number, book_name, chapter, verse, text) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const verse of SEED_VERSES) {
        const bibleId = bibleIds[verse.bibleCode];
        if (bibleId) {
          insertVerse.run(
            bibleId,
            verse.bookNumber,
            verse.bookName,
            verse.chapter,
            verse.verse,
            verse.text
          );
        }
      }
    }

    const hymnCount = db.prepare('SELECT COUNT(*) as count FROM hymns').get() as { count: number };
    if (hymnCount.count === 0) {
      const insertHymn = db.prepare(
        'INSERT INTO hymns (number, title, category, author, musical_key, slides_json) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const hymn of SEED_HYMNS) {
        insertHymn.run(
          hymn.number,
          hymn.title,
          hymn.category,
          hymn.author,
          hymn.musical_key,
          JSON.stringify(hymn.slides)
        );
      }
    }

    const sceneCount = db.prepare('SELECT COUNT(*) as count FROM scenes').get() as { count: number };
    if (sceneCount.count === 0) {
      const insertScene = db.prepare(
        'INSERT INTO scenes (name, sort_order, sources_json, transition_type, transition_ms) VALUES (?, ?, ?, ?, ?)'
      );
      for (const scene of SEED_SCENES) {
        insertScene.run(
          scene.name,
          scene.sort_order,
          JSON.stringify(scene.sources),
          scene.transition_type,
          scene.transition_ms
        );
      }
    }

    const ltCount = db.prepare('SELECT COUNT(*) as count FROM lower_thirds').get() as {
      count: number;
    };
    if (ltCount.count === 0) {
      const insertLt = db.prepare(
        'INSERT INTO lower_thirds (title, subtitle, theme, config_json, is_favorite) VALUES (?, ?, ?, ?, ?)'
      );
      insertLt.run(
        'Pastor Juan Pérez',
        'Mensaje Principal — Domingo de Adoración',
        'sacred-gold',
        JSON.stringify({ position: 'bottom-left', animation: 'slide-up', showQr: false }),
        1
      );
      insertLt.run(
        'Ministerio de Alabanza El Shaddai',
        'Tiempo de Adoración en Vivo',
        'electric-blue',
        JSON.stringify({ position: 'bottom-left', animation: 'fade', showQr: false }),
        1
      );
      insertLt.run(
        'Ofrendas y Diezmos',
        'Escanea el código QR o visita elshaddai.org/ofrendas',
        'sacred-gold',
        JSON.stringify({ position: 'bottom-right', animation: 'slide-left', showQr: true }),
        0
      );
      insertLt.run(
        'Peticiones de Oración',
        'Escríbenos tu petición en el chat en vivo',
        'radiant-cyan',
        JSON.stringify({ position: 'bottom-center', animation: 'fade', showQr: false }),
        0
      );
    }

    const targetCount = db.prepare('SELECT COUNT(*) as count FROM stream_targets').get() as {
      count: number;
    };
    if (targetCount.count === 0) {
      const insertTarget = db.prepare(
        'INSERT INTO stream_targets (platform, name, rtmp_url, stream_key, is_enabled) VALUES (?, ?, ?, ?, ?)'
      );
      insertTarget.run(
        'youtube',
        'YouTube Live — Canal Principal',
        'rtmp://a.rtmp.youtube.com/live2',
        'yt-demo-key-configurar',
        1
      );
      insertTarget.run(
        'facebook',
        'Facebook Live — Página Iglesia',
        'rtmps://live-api-s.facebook.com:443/rtmp/',
        'fb-demo-key-configurar',
        1
      );
      insertTarget.run(
        'twitch',
        'Twitch — Respaldo HD',
        'rtmp://live.twitch.tv/app/',
        'tw-demo-key-configurar',
        0
      );
    }

    const upsertSetting = db.prepare(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
    );
    const defaultSettings: Array<[string, string]> = [
      ['church_name', 'Iglesia El Shaddai Gran Visión'],
      ['studio_mode', 'simplified'],
      ['video_resolution', '1920x1080'],
      ['video_fps', '60'],
      ['video_bitrate_kbps', '4500'],
      ['audio_sample_rate', '48000'],
      ['hardware_encoder', 'auto'],
    ];
    for (const [key, value] of defaultSettings) {
      upsertSetting.run(key, value);
    }
  });

  runSeed();

  const dataDir = path.resolve(__dirname, '..', 'data');
  importRvr1960FromFile(db, path.join(dataDir, 'rvr1960.json'));
  importNviFromFile(db, path.join(dataDir, 'nvi.json'));
  const inspiradoCount = importHimnarioInspiradoFromFile(
    db,
    path.join(dataDir, 'himnario-inspirado.json')
  );
  if (inspiradoCount === 0) {
    importHymnsFromDirectory(db, path.join(dataDir, 'himnario-raw'));
  }
}
