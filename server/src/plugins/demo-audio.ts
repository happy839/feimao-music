/** 按曲目种子合成一小段八音盒旋律，保证没有外网时也能完整播放。 */

import { Buffer } from 'node:buffer';
import { findDemoTrack, DEMO_SECONDS } from './demo-catalog';

const SAMPLE_RATE = 22050;
const SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
const cache = new Map<string, Buffer>();

function makeRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function renderWav(seed: number, seconds = DEMO_SECONDS): Buffer {
  const total = SAMPLE_RATE * seconds;
  const pcm = Buffer.alloc(total * 2);
  const rng = makeRng(seed);
  const root = SCALE[Math.abs(seed) % 5];
  const noteLen = Math.floor(SAMPLE_RATE * 0.5);
  const notes: number[] = [];
  for (let i = 0; i < Math.ceil(total / noteLen); i += 1) {
    notes.push(SCALE[Math.floor(rng() * SCALE.length)]);
  }

  for (let i = 0; i < total; i += 1) {
    const t = i / SAMPLE_RATE;
    const local = (i % noteLen) / noteLen;
    const env = Math.min(local / 0.04, (1 - local) / 0.25, 1);
    const freq = notes[Math.floor(i / noteLen)] ?? root;
    const tone = Math.sin(2 * Math.PI * freq * t) * 0.22 * Math.max(0, env);
    const pad = Math.sin(2 * Math.PI * root * 0.5 * t) * 0.06;
    const fifth = Math.sin(2 * Math.PI * root * 0.75 * t) * 0.03;
    const sample = Math.max(-1, Math.min(1, tone + pad + fifth));
    pcm.writeInt16LE((sample * 32767) | 0, i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export function demoWav(trackId: string): Buffer | null {
  const track = findDemoTrack(trackId);
  if (!track) return null;
  const cached = cache.get(track.id);
  if (cached) return cached;
  const wav = renderWav(track.seed, DEMO_SECONDS);
  cache.set(track.id, wav);
  return wav;
}
