import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type { HymnSlide } from './types';

const CANONICAL_BOOKS: Record<string, number> = {
  Génesis: 1,
  Éxodo: 2,
  Levítico: 3,
  Números: 4,
  Deuteronomio: 5,
  Josué: 6,
  Jueces: 7,
  Rut: 8,
  '1 Samuel': 9,
  '2 Samuel': 10,
  '1 Reyes': 11,
  '2 Reyes': 12,
  '1 Crónicas': 13,
  '2 Crónicas': 14,
  Esdras: 15,
  Nehemías: 16,
  Ester: 17,
  Job: 18,
  Salmos: 19,
  Proverbios: 20,
  Eclesiastés: 21,
  Cantares: 22,
  Isaías: 23,
  Jeremías: 24,
  Lamentaciones: 25,
  Ezequiel: 26,
  Daniel: 27,
  Oseas: 28,
  Joel: 29,
  Amós: 30,
  Abdías: 31,
  Jonás: 32,
  Miqueas: 33,
  Nahúm: 34,
  Habacuc: 35,
  Sofonías: 36,
  Hageo: 37,
  Zacarías: 38,
  Malaquías: 39,
  Mateo: 40,
  Marcos: 41,
  Lucas: 42,
  Juan: 43,
  Hechos: 44,
  Romanos: 45,
  '1 Corintios': 46,
  '2 Corintios': 47,
  Gálatas: 48,
  Efesios: 49,
  Filipenses: 50,
  Colosenses: 51,
  '1 Tesalonicenses': 52,
  '2 Tesalonicenses': 53,
  '1 Timoteo': 54,
  '2 Timoteo': 55,
  Tito: 56,
  Filemón: 57,
  Hebreos: 58,
  Santiago: 59,
  '1 Pedro': 60,
  '2 Pedro': 61,
  '1 Juan': 62,
  '2 Juan': 63,
  '3 Juan': 64,
  Judas: 65,
  Apocalipsis: 66,
};

function getOrCreateBibleId(db: Database.Database, code: string, name: string, isDefault: number): number {
  const existing = db.prepare('SELECT id FROM bibles WHERE code = ?').get(code) as
    | { id: number }
    | undefined;
  if (existing) return existing.id;
  const info = db
    .prepare('INSERT INTO bibles (code, name, language, is_default) VALUES (?, ?, ?, ?)')
    .run(code, name, 'es', isDefault);
  return Number(info.lastInsertRowid);
}

export function importRvr1960FromFile(db: Database.Database, filePath: string): number {
  if (!fs.existsSync(filePath)) return 0;
  const bibleId = getOrCreateBibleId(db, 'RVR1960', 'Reina-Valera 1960', 1);
  const existingCount = db
    .prepare('SELECT COUNT(*) as c FROM bible_verses WHERE bible_id = ?')
    .get(bibleId) as { c: number };
  if (existingCount.c > 1000) return 0;

  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<
    string,
    Record<string, Record<string, string>>
  >;

  const insert = db.prepare(
    'INSERT INTO bible_verses (bible_id, book_number, book_name, chapter, verse, text) VALUES (?, ?, ?, ?, ?, ?)'
  );

  let count = 0;
  const run = db.transaction(() => {
    db.prepare('DELETE FROM bible_verses WHERE bible_id = ?').run(bibleId);
    let fallbackBookNum = 1;
    for (const [bookName, chapters] of Object.entries(raw)) {
      const bookNum = CANONICAL_BOOKS[bookName] ?? fallbackBookNum++;
      for (const [chapterStr, verses] of Object.entries(chapters)) {
        const chapter = Number(chapterStr);
        for (const [verseStr, text] of Object.entries(verses)) {
          const verse = Number(verseStr);
          insert.run(bibleId, bookNum, bookName, chapter, verse, text.trim());
          count++;
        }
      }
    }
  });
  run();
  return count;
}

interface NviJson {
  books: Array<{
    human: string;
    chapters: Array<{
      usfm: string;
      items: Array<{
        type: string;
        verse_numbers?: number[];
        lines?: string[];
      }>;
    }>;
  }>;
}

export function importNviFromFile(db: Database.Database, filePath: string): number {
  if (!fs.existsSync(filePath)) return 0;
  const bibleId = getOrCreateBibleId(db, 'NVI', 'Nueva Versión Internacional', 0);
  const existingCount = db
    .prepare('SELECT COUNT(*) as c FROM bible_verses WHERE bible_id = ?')
    .get(bibleId) as { c: number };
  if (existingCount.c > 1000) return 0;

  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as NviJson;
  const insert = db.prepare(
    'INSERT INTO bible_verses (bible_id, book_number, book_name, chapter, verse, text) VALUES (?, ?, ?, ?, ?, ?)'
  );

  let count = 0;
  const run = db.transaction(() => {
    db.prepare('DELETE FROM bible_verses WHERE bible_id = ?').run(bibleId);
    raw.books.forEach((book, bookIdx) => {
      const bookNum = CANONICAL_BOOKS[book.human] ?? bookIdx + 1;
      book.chapters.forEach((chap, chapIdx) => {
        const chapterNum = Number(chap.usfm.split('.')[1] ?? chapIdx + 1);
        const verseMap = new Map<number, string[]>();

        for (const item of chap.items) {
          if (item.type !== 'verse' || !item.verse_numbers?.length || !item.lines?.length) {
            continue;
          }
          const vNum = item.verse_numbers[0]!;
          const existing = verseMap.get(vNum) ?? [];
          existing.push(item.lines.join(' ').trim());
          verseMap.set(vNum, existing);
        }

        for (const [vNum, parts] of verseMap.entries()) {
          const text = parts.join(' ').replace(/\s+/g, ' ').trim();
          if (text) {
            insert.run(bibleId, bookNum, book.human, chapterNum, vNum, text);
            count++;
          }
        }
      });
    });
  });
  run();
  return count;
}

function walkJsonFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsonFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      results.push(full);
    }
  }
  return results;
}

interface RawHymnFile {
  himno?: number;
  coro?: number;
  titulo: string;
  versos: Array<Record<string, string>>;
  letra?: string;
}

export function importHymnsFromDirectory(db: Database.Database, dirPath: string): number {
  const files = walkJsonFiles(dirPath);
  if (files.length === 0) return 0;

  const insert = db.prepare(
    'INSERT INTO hymns (number, title, category, author, musical_key, slides_json) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const existsStmt = db.prepare('SELECT id FROM hymns WHERE title = ?');

  let count = 0;
  const run = db.transaction(() => {
    for (const file of files) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf-8')) as RawHymnFile;
        if (!parsed.titulo || !Array.isArray(parsed.versos)) continue;
        if (existsStmt.get(parsed.titulo.trim())) continue;

        const isCoro = parsed.coro !== undefined;
        const number = parsed.himno ?? null;
        const category = isCoro ? 'Coros de Adoración' : 'Himnario Cristiano';

        const slides: HymnSlide[] = [];
        for (const vObj of parsed.versos) {
          for (const [key, htmlText] of Object.entries(vObj)) {
            const lines = htmlText
              .split(/<br\s*\/?>/i)
              .map((l) => l.trim())
              .filter(Boolean);
            if (lines.length === 0) continue;
            const isChorus = key.toLowerCase().includes('coro');
            slides.push({
              type: isChorus ? 'chorus' : 'verse',
              label: isChorus ? 'Coro' : `Estrofa ${key}`,
              lines,
            });
          }
        }

        if (slides.length === 0) continue;
        insert.run(
          number,
          parsed.titulo.trim(),
          category,
          parsed.letra?.trim() || null,
          null,
          JSON.stringify(slides)
        );
        count++;
      } catch {
        // Skip malformed hymn JSON
      }
    }
  });
  run();
  return count;
}

interface InspiradoJsonItem {
  number: number | null;
  title: string;
  category?: string;
  author?: string | null;
  musical_key?: string | null;
  slides: HymnSlide[];
}

export function importHimnarioInspiradoFromFile(
  db: Database.Database,
  filePath: string
): number {
  if (!fs.existsSync(filePath)) return 0;
  const items = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as InspiradoJsonItem[];
  if (!Array.isArray(items) || items.length === 0) return 0;

  const currentCount = db
    .prepare("SELECT COUNT(*) as c FROM hymns WHERE category = 'Himnario Inspirado'")
    .get() as { c: number };
  if (currentCount.c >= 300) return 0;

  const insert = db.prepare(
    'INSERT INTO hymns (number, title, category, author, musical_key, slides_json) VALUES (?, ?, ?, ?, ?, ?)'
  );

  let count = 0;
  const run = db.transaction(() => {
    db.prepare('DELETE FROM hymns').run();
    for (const item of items) {
      if (!item.title?.trim() || !Array.isArray(item.slides) || item.slides.length === 0) {
        continue;
      }
      insert.run(
        item.number ?? null,
        item.title.trim(),
        item.category || 'Himnario Inspirado',
        item.author ?? null,
        item.musical_key ?? null,
        JSON.stringify(item.slides)
      );
      count++;
    }
  });
  run();
  return count;
}
