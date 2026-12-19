import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { seedDatabase } from './seed';
import type {
  Bible,
  BibleVerse,
  Hymn,
  HymnImportItem,
  LowerThird,
  LowerThirdInput,
  Scene,
  SceneInput,
  Setting,
  StreamTarget,
  StreamTargetInput,
  StudioSnapshot,
} from './types';

export class ElShaddaiDatabase {
  public readonly db: Database.Database;

  constructor(dbPath: string) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(dbPath);
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('journal_mode = WAL');

    const schemaPath = path.resolve(__dirname, '..', 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
    this.db.exec(schemaSql);
  }

  seed(): void {
    seedDatabase(this.db);
  }

  getBibles(): Bible[] {
    return this.db.prepare('SELECT * FROM bibles ORDER BY is_default DESC, id ASC').all() as Bible[];
  }

  searchBibleVerses(query: string, bibleId?: number, limit = 25): BibleVerse[] {
    const trimmed = query.trim();
    if (!trimmed) {
      if (bibleId) {
        return this.db
          .prepare('SELECT * FROM bible_verses WHERE bible_id = ? ORDER BY book_number, chapter, verse LIMIT ?')
          .all(bibleId, limit) as BibleVerse[];
      }
      return this.db
        .prepare('SELECT * FROM bible_verses ORDER BY book_number, chapter, verse LIMIT ?')
        .all(limit) as BibleVerse[];
    }

    // Smart reference lookup: e.g. "Juan 3:16", "Salmos 23", "1 Juan 4:8"
    const refMatch = trimmed.match(/^([1-3]?\s*[a-záéíóúñü]+)\s+(\d+)(?::(\d+))?$/i);
    if (refMatch) {
      const bookQuery = `%${refMatch[1]!.trim()}%`;
      const chapter = Number(refMatch[2]);
      const verse = refMatch[3] ? Number(refMatch[3]) : null;
      const conditions = ['book_name LIKE ?', 'chapter = ?'];
      const params: Array<string | number> = [bookQuery, chapter];

      if (bibleId) {
        conditions.push('bible_id = ?');
        params.push(bibleId);
      }
      if (verse !== null) {
        conditions.push('verse = ?');
        params.push(verse);
      }
      params.push(limit);

      return this.db
        .prepare(
          `SELECT * FROM bible_verses WHERE ${conditions.join(' AND ')} ORDER BY book_number, chapter, verse LIMIT ?`
        )
        .all(...params) as BibleVerse[];
    }

    const like = `%${trimmed}%`;
    if (bibleId) {
      return this.db
        .prepare(
          `SELECT * FROM bible_verses
           WHERE bible_id = ? AND (book_name LIKE ? OR text LIKE ?)
           ORDER BY book_number, chapter, verse LIMIT ?`
        )
        .all(bibleId, like, like, limit) as BibleVerse[];
    }

    return this.db
      .prepare(
        `SELECT * FROM bible_verses
         WHERE book_name LIKE ? OR text LIKE ?
         ORDER BY book_number, chapter, verse LIMIT ?`
      )
      .all(like, like, limit) as BibleVerse[];
  }

  searchHymns(query = '', limit = 500): Hymn[] {
    const trimmed = query.trim();
    if (!trimmed) {
      return this.db
        .prepare('SELECT * FROM hymns ORDER BY COALESCE(number, 999999) ASC, title ASC LIMIT ?')
        .all(limit) as Hymn[];
    }

    const maybeNumber = Number(trimmed);
    if (Number.isInteger(maybeNumber) && maybeNumber > 0) {
      return this.db
        .prepare(
          'SELECT * FROM hymns WHERE number = ? OR title LIKE ? ORDER BY COALESCE(number, 999999) ASC LIMIT ?'
        )
        .all(maybeNumber, `%${trimmed}%`, limit) as Hymn[];
    }

    const like = `%${trimmed}%`;
    return this.db
      .prepare(
        `SELECT * FROM hymns
         WHERE title LIKE ? OR category LIKE ? OR slides_json LIKE ?
         ORDER BY COALESCE(number, 999999) ASC, title ASC LIMIT ?`
      )
      .all(like, like, like, limit) as Hymn[];
  }

  getScenes(): Scene[] {
    return this.db
      .prepare('SELECT * FROM scenes ORDER BY sort_order ASC, id ASC')
      .all() as Scene[];
  }

  createScene(input: SceneInput): Scene {
    const info = this.db
      .prepare(
        `INSERT INTO scenes (name, sort_order, sources_json, transition_type, transition_ms)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        input.name.trim(),
        input.sort_order ?? 10,
        input.sources_json ?? '[]',
        input.transition_type ?? 'fade',
        input.transition_ms ?? 300
      );
    return this.db
      .prepare('SELECT * FROM scenes WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as Scene;
  }

  updateScene(id: number, input: Partial<SceneInput>): Scene {
    const current = this.db.prepare('SELECT * FROM scenes WHERE id = ?').get(id) as
      | Scene
      | undefined;
    if (!current) {
      throw new Error(`Escena ${id} no encontrada`);
    }
    this.db
      .prepare(
        `UPDATE scenes
         SET name = ?, sort_order = ?, sources_json = ?, transition_type = ?, transition_ms = ?
         WHERE id = ?`
      )
      .run(
        input.name?.trim() ?? current.name,
        input.sort_order ?? current.sort_order,
        input.sources_json ?? current.sources_json,
        input.transition_type ?? current.transition_type,
        input.transition_ms ?? current.transition_ms,
        id
      );
    return this.db.prepare('SELECT * FROM scenes WHERE id = ?').get(id) as Scene;
  }

  deleteScene(id: number): void {
    this.db.prepare('DELETE FROM scenes WHERE id = ?').run(id);
  }

  getLowerThirds(): LowerThird[] {
    return this.db
      .prepare('SELECT * FROM lower_thirds ORDER BY is_favorite DESC, id ASC')
      .all() as LowerThird[];
  }

  createLowerThird(input: LowerThirdInput): LowerThird {
    const info = this.db
      .prepare(
        `INSERT INTO lower_thirds (title, subtitle, theme, config_json, is_favorite)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        input.title.trim(),
        input.subtitle?.trim() || null,
        input.theme ?? 'sacred-gold',
        input.config_json ?? JSON.stringify({ position: 'bottom-left', animation: 'slide-up' }),
        input.is_favorite ?? 0
      );
    return this.db
      .prepare('SELECT * FROM lower_thirds WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as LowerThird;
  }

  updateLowerThird(id: number, input: LowerThirdInput): LowerThird {
    this.db
      .prepare(
        `UPDATE lower_thirds
         SET title = ?, subtitle = ?, theme = ?, config_json = ?, is_favorite = ?
         WHERE id = ?`
      )
      .run(
        input.title.trim(),
        input.subtitle?.trim() || null,
        input.theme ?? 'sacred-gold',
        input.config_json ?? JSON.stringify({ position: 'bottom-left', animation: 'slide-up' }),
        input.is_favorite ?? 0,
        id
      );
    return this.db.prepare('SELECT * FROM lower_thirds WHERE id = ?').get(id) as LowerThird;
  }

  deleteLowerThird(id: number): void {
    this.db.prepare('DELETE FROM lower_thirds WHERE id = ?').run(id);
  }

  importHymnsBulk(items: HymnImportItem[]): number {
    const insert = this.db.prepare(
      `INSERT INTO hymns (number, title, category, author, musical_key, slides_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const run = this.db.transaction((rows: HymnImportItem[]) => {
      let inserted = 0;
      for (const item of rows) {
        if (!item.title?.trim() || !Array.isArray(item.slides) || item.slides.length === 0) {
          continue;
        }
        insert.run(
          item.number ?? null,
          item.title.trim(),
          item.category ?? 'Himnario Inspirado',
          item.author ?? null,
          item.musical_key ?? null,
          JSON.stringify(item.slides)
        );
        inserted += 1;
      }
      return inserted;
    });
    return run(items);
  }

  getStreamTargets(): StreamTarget[] {
    return this.db.prepare('SELECT * FROM stream_targets ORDER BY id ASC').all() as StreamTarget[];
  }

  createStreamTarget(input: StreamTargetInput): StreamTarget {
    const info = this.db
      .prepare(
        `INSERT INTO stream_targets (platform, name, rtmp_url, stream_key, is_enabled)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        input.platform,
        input.name.trim(),
        input.rtmp_url.trim(),
        input.stream_key.trim(),
        input.is_enabled ?? 1
      );
    return this.db
      .prepare('SELECT * FROM stream_targets WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as StreamTarget;
  }

  updateStreamTarget(id: number, input: Partial<StreamTargetInput>): StreamTarget {
    const current = this.db.prepare('SELECT * FROM stream_targets WHERE id = ?').get(id) as
      | StreamTarget
      | undefined;
    if (!current) {
      throw new Error(`Destino RTMP ${id} no encontrado`);
    }
    this.db
      .prepare(
        `UPDATE stream_targets
         SET platform = ?, name = ?, rtmp_url = ?, stream_key = ?, is_enabled = ?
         WHERE id = ?`
      )
      .run(
        input.platform ?? current.platform,
        input.name?.trim() ?? current.name,
        input.rtmp_url?.trim() ?? current.rtmp_url,
        input.stream_key?.trim() ?? current.stream_key,
        input.is_enabled ?? current.is_enabled,
        id
      );
    return this.db.prepare('SELECT * FROM stream_targets WHERE id = ?').get(id) as StreamTarget;
  }

  deleteStreamTarget(id: number): void {
    this.db.prepare('DELETE FROM stream_targets WHERE id = ?').run(id);
  }

  getSettings(): Record<string, string> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as Setting[];
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(key, value);
  }

  getStudioSnapshot(): StudioSnapshot {
    return {
      bibles: this.getBibles(),
      hymns: this.searchHymns(),
      scenes: this.getScenes(),
      lowerThirds: this.getLowerThirds(),
      streamTargets: this.getStreamTargets(),
      settings: this.getSettings(),
    };
  }

  close(): void {
    this.db.close();
  }
}

export function createDatabase(dbPath: string, autoSeed = true): ElShaddaiDatabase {
  const instance = new ElShaddaiDatabase(dbPath);
  if (autoSeed) {
    instance.seed();
  }
  return instance;
}
