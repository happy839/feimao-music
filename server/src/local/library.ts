/** 扫描本机音频文件，读标签和同名歌词，当作「本地」音源。 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parseFile } from 'music-metadata';
import { enrichLyricLines, mergeLyricLines } from '../../../shared/lyrics';
import type { LyricLine } from '../../../shared/types';
import { HttpError } from '../errors';
import { parseLrc } from '../plugins/lrc';
import type { SourcePlugin, SourceTrack } from '../plugins/types';

const AUDIO = new Set(['.mp3', '.flac', '.m4a', '.ogg', '.wav']);

export interface LocalTrack {
  id: string;
  filePath: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  hasCover: boolean;
}

let database: DatabaseSync | null = null;
let coverDir = '';

export function initLocalLibrary(db: DatabaseSync, dataDir: string): void {
  database = db;
  coverDir = path.join(dataDir, 'covers');
  fs.mkdirSync(coverDir, { recursive: true });
  db.exec(`
    CREATE TABLE IF NOT EXISTS local_tracks (
      id TEXT PRIMARY KEY,
      file_path TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT NOT NULL DEFAULT '',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      has_cover INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);
}

function db(): DatabaseSync {
  if (!database) throw new HttpError(500, '本地曲库还没有准备好');
  return database;
}

function trackId(filePath: string): string {
  return `l${createHash('sha1').update(filePath).digest('hex').slice(0, 16)}`;
}

function walk(dir: string, acc: string[], limit: number): void {
  if (acc.length >= limit) return;
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (acc.length >= limit) return;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc, limit);
    else if (AUDIO.has(path.extname(entry.name).toLowerCase())) acc.push(full);
  }
}

function sidecar(filePath: string, suffix: string): string {
  const parsed = path.parse(filePath);
  const candidate = path.join(parsed.dir, `${parsed.name}${suffix}`);
  return fs.existsSync(candidate) ? candidate : '';
}

function readLrc(filePath: string): LyricLine[] {
  if (!filePath) return [];
  try {
    return parseLrc(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return [];
  }
}

export async function scanLocalFolder(folder: string): Promise<{ added: number; folder: string }> {
  const resolved = path.resolve(folder);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new HttpError(400, '这个文件夹不存在，请重新选择');
  }
  const files: string[] = [];
  walk(resolved, files, 2000);
  const now = new Date().toISOString();
  let added = 0;
  for (const filePath of files) {
    let title = path.parse(filePath).name;
    let artist = '未知歌手';
    let album = '';
    let durationMs = 0;
    let hasCover = 0;
    try {
      const metadata = await parseFile(filePath, { duration: true });
      title = metadata.common.title?.trim() || title;
      artist = metadata.common.artist?.trim() || metadata.common.artists?.[0] || artist;
      album = metadata.common.album?.trim() || '';
      durationMs = Math.round((metadata.format.duration || 0) * 1000);
      const picture = metadata.common.picture?.[0];
      const id = trackId(filePath);
      const folderArt = picture ? null : folderCover(filePath);
      const bytes = picture ? Buffer.from(picture.data) : folderArt;
      const dest = path.join(coverDir, `${id}.img`);
      if (bytes && bytes.length > 32) {
        fs.writeFileSync(dest, bytes);
        hasCover = 1;
      } else if (fs.existsSync(dest)) {
        fs.unlinkSync(dest);
      }
    } catch {
      const folderArt = folderCover(filePath);
      if (folderArt) {
        fs.writeFileSync(path.join(coverDir, `${trackId(filePath)}.img`), folderArt);
        hasCover = 1;
      }
    }
    db()
      .prepare(
        `INSERT INTO local_tracks (id, file_path, title, artist, album, duration_ms, has_cover, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(file_path) DO UPDATE SET
           title = excluded.title,
           artist = excluded.artist,
           album = excluded.album,
           duration_ms = excluded.duration_ms,
           has_cover = excluded.has_cover,
           updated_at = excluded.updated_at`,
      )
      .run(trackId(filePath), filePath, title.slice(0, 200), artist.slice(0, 200), album.slice(0, 200), durationMs, hasCover, now);
    added += 1;
  }
  return { added, folder: resolved };
}

export function listLocalTracks(): LocalTrack[] {
  const rows = db().prepare('SELECT id, file_path, title, artist, album, duration_ms, has_cover FROM local_tracks ORDER BY title').all() as unknown as Array<{
    id: string;
    file_path: string;
    title: string;
    artist: string;
    album: string;
    duration_ms: number;
    has_cover: number;
  }>;
  return rows.map((row) => ({
    id: row.id,
    filePath: row.file_path,
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationMs: Number(row.duration_ms) || 0,
    hasCover: Number(row.has_cover) === 1,
  }));
}

export function localFilePath(id: string): string | null {
  const row = db().prepare('SELECT file_path FROM local_tracks WHERE id = ?').get(id) as { file_path: string } | undefined;
  if (!row || !fs.existsSync(row.file_path)) return null;
  return row.file_path;
}

const FOLDER_COVERS = ['cover.jpg', 'cover.jpeg', 'cover.png', 'folder.jpg', 'folder.jpeg', 'folder.png', 'Cover.jpg', 'Folder.jpg'];

function folderCover(filePath: string): Buffer | null {
  const dir = path.dirname(filePath);
  for (const name of FOLDER_COVERS) {
    const candidate = path.join(dir, name);
    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile() && stat.size > 32 && stat.size < 2_000_000) return fs.readFileSync(candidate);
    } catch {
      // 这个名字不存在就试下一个。
    }
  }
  return null;
}

export function localCoverBytes(id: string): Buffer | null {
  const file = path.join(coverDir, `${id}.img`);
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file);
}

export async function localLyrics(id: string): Promise<LyricLine[]> {
  const filePath = localFilePath(id);
  if (!filePath) return [];
  const original = readLrc(sidecar(filePath, '.lrc'));
  const translated = readLrc(sidecar(filePath, '.tr.lrc'));
  const romanized = readLrc(sidecar(filePath, '.roma.lrc'));
  return enrichLyricLines(mergeLyricLines(original, translated, romanized));
}

export function createLocalPlugin(): SourcePlugin {
  return {
    meta: {
      id: 'local',
      name: '本地',
      stability: 'demo',
      configured: true,
      defaultEnabled: true,
      description: '这台设备上选择的音乐文件夹。',
      stabilityNote: '文件在你自己的电脑或手机里，不经过其他平台。',
    },
    async search(query) {
      const needle = query.trim().toLowerCase();
      return listLocalTracks()
        .filter((track) => `${track.title} ${track.artist} ${track.album}`.toLowerCase().includes(needle))
        .map((track) => ({
          sourceTrackId: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          durationMs: track.durationMs,
          playable: true,
        }) satisfies SourceTrack);
    },
    async getPlayUrl(trackId) {
      if (!localFilePath(trackId)) return { playable: false, reason: '找不到这个本地文件，请重新扫描' };
      return { playable: true, url: `internal://local/${trackId}` };
    },
    async getLyric(trackId) {
      return localLyrics(trackId);
    },
    async getCover() {
      return null;
    },
    async getPlaylist() {
      return null;
    },
  };
}
