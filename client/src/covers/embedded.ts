/** 从音频字节里取出内嵌封面。只认普通图片块，不解析播放地址。 */

function text(bytes: Uint8Array, start: number, end: number): string {
  return new TextDecoder('latin1').decode(bytes.subarray(start, end));
}

function cstring(bytes: Uint8Array, start: number): number {
  let end = start;
  while (end < bytes.length && bytes[end] !== 0) end += 1;
  return end;
}

function synchsafe(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] & 0x7f) << 21) | ((bytes[offset + 1] & 0x7f) << 14) | ((bytes[offset + 2] & 0x7f) << 7) | (bytes[offset + 3] & 0x7f);
}

function pictureBlob(bytes: Uint8Array, mime: string): Blob | null {
  if (bytes.length < 32) return null;
  const type = mime.toLowerCase().includes('png') || (bytes[0] === 0x89 && bytes[1] === 0x50) ? 'image/png' : 'image/jpeg';
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type });
}

function id3Picture(bytes: Uint8Array): Blob | null {
  if (text(bytes, 0, 3) !== 'ID3' || bytes.length < 10) return null;
  const tagSize = synchsafe(bytes, 6);
  let offset = 10;
  const end = Math.min(bytes.length, 10 + tagSize);
  while (offset + 10 < end) {
    const id = text(bytes, offset, offset + 4);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const size = (bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7];
    const body = offset + 10;
    if (id === 'APIC' && body + size <= bytes.length) {
      const encoding = bytes[body];
      const mimeEnd = cstring(bytes, body + 1);
      const mime = text(bytes, body + 1, mimeEnd);
      let cursor = mimeEnd + 2;
      if (encoding === 1 || encoding === 2) {
        while (cursor + 1 < body + size && !(bytes[cursor] === 0 && bytes[cursor + 1] === 0)) cursor += 2;
        cursor += 2;
      } else {
        cursor = cstring(bytes, cursor) + 1;
      }
      if (cursor < body + size) return pictureBlob(bytes.subarray(cursor, body + size), mime);
    }
    offset = body + size;
  }
  return null;
}

function flacPicture(block: Uint8Array): Blob | null {
  if (block.length < 32) return null;
  let cursor = 4;
  const mimeLen = (block[cursor] << 24) | (block[cursor + 1] << 16) | (block[cursor + 2] << 8) | block[cursor + 3];
  cursor += 4;
  const mime = text(block, cursor, cursor + mimeLen);
  cursor += mimeLen;
  const descLen = (block[cursor] << 24) | (block[cursor + 1] << 16) | (block[cursor + 2] << 8) | block[cursor + 3];
  cursor += 4 + descLen + 16;
  const dataLen = (block[cursor] << 24) | (block[cursor + 1] << 16) | (block[cursor + 2] << 8) | block[cursor + 3];
  cursor += 4;
  if (cursor + dataLen > block.length) return null;
  return pictureBlob(block.subarray(cursor, cursor + dataLen), mime);
}

function flac(bytes: Uint8Array): Blob | null {
  if (text(bytes, 0, 4) !== 'fLaC') return null;
  let offset = 4;
  while (offset + 4 < bytes.length) {
    const header = bytes[offset];
    const length = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    const type = header & 0x7f;
    const block = bytes.subarray(offset + 4, offset + 4 + length);
    if (type === 6) return flacPicture(block);
    offset += 4 + length;
    if (header & 0x80) break;
  }
  return null;
}

function findBytes(bytes: Uint8Array, needle: string, from = 0): number {
  const raw = new TextEncoder().encode(needle);
  for (let i = from; i + raw.length < bytes.length; i += 1) {
    let match = true;
    for (let j = 0; j < raw.length; j += 1) {
      if (bytes[i + j] !== raw[j]) {
        match = false;
        break;
      }
    }
    if (match) return i;
  }
  return -1;
}

function mp4Cover(bytes: Uint8Array): Blob | null {
  const at = findBytes(bytes, 'covr');
  if (at < 0) return null;
  const slice = bytes.subarray(at, Math.min(bytes.length, at + 1_500_000));
  const jpeg = slice.indexOf(0xff);
  for (let i = 0; i < slice.length - 3; i += 1) {
    if (slice[i] === 0xff && slice[i + 1] === 0xd8 && slice[i + 2] === 0xff) {
      let end = i + 3;
      while (end + 1 < slice.length && !(slice[end] === 0xff && slice[end + 1] === 0xd9)) end += 1;
      return pictureBlob(slice.subarray(i, Math.min(slice.length, end + 2)), 'image/jpeg');
    }
  }
  void jpeg;
  const png = findBytes(slice, '\x89PNG');
  if (png >= 0) return pictureBlob(slice.subarray(png, Math.min(slice.length, png + 1_000_000)), 'image/png');
  return null;
}

function oggPicture(bytes: Uint8Array): Blob | null {
  const marker = 'METADATA_BLOCK_PICTURE=';
  const at = findBytes(bytes, marker);
  if (at < 0) return null;
  const start = at + marker.length;
  let end = start;
  while (end < bytes.length && bytes[end] !== 0 && bytes[end] !== 0x0a) end += 1;
  try {
    const binary = Uint8Array.from(atob(text(bytes, start, end)), (char) => char.charCodeAt(0));
    return flacPicture(binary);
  } catch {
    return null;
  }
}

export function pictureFromAudio(bytes: Uint8Array): Blob | null {
  return id3Picture(bytes) || flac(bytes) || oggPicture(bytes) || mp4Cover(bytes);
}
