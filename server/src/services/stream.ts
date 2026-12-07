/** 音频代理。客户端只访问本机地址，由服务端带上 Referer 去拉平台已经返回的文件。 */

import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { HttpError } from '../errors';
import { localFilePath } from '../local/library';
import { demoWav } from '../plugins/demo-audio';
import { BROWSER_UA, isAllowedPlayUrl } from '../plugins/http';
import type { PlayUrlResult } from '../plugins/types';

interface ByteRange {
  status: 200 | 206 | 416;
  start: number;
  end: number;
}

export function parseRange(range: string | undefined, size: number): ByteRange {
  if (!range) return { status: 200, start: 0, end: size - 1 };
  const matched = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!matched || size <= 0) return { status: 416, start: 0, end: 0 };
  let start = matched[1] ? Number(matched[1]) : NaN;
  let end = matched[2] ? Number(matched[2]) : size - 1;
  if (!matched[1] && matched[2]) {
    const suffix = Number(matched[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || end < start) {
    return { status: 416, start: 0, end: 0 };
  }
  return { status: 206, start, end: Math.min(end, size - 1) };
}

async function fetchPublic(
  url: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  trustedOrigin?: string,
): Promise<Response> {
  let current = url;
  for (let hop = 0; hop < 3; hop += 1) {
    if (!isAllowedPlayUrl(current, trustedOrigin)) throw new HttpError(422, '播放地址无效或指向内网，已拒绝');
    const response = await fetch(current, { headers, signal, redirect: 'manual' });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new HttpError(502, '音源重定向无效');
      current = new URL(location, current).toString();
      continue;
    }
    return response;
  }
  throw new HttpError(502, '音源重定向次数过多');
}

export function sendBuffer(reply: FastifyReply, body: Buffer, type: string, rangeHeader: string | undefined): FastifyReply {
  const range = parseRange(rangeHeader, body.length);
  reply.header('Accept-Ranges', 'bytes');
  reply.header('Content-Type', type);
  if (range.status === 416) {
    reply.header('Content-Range', `bytes */${body.length}`);
    return reply.code(416).send({ error: '请求的音频范围无效' });
  }
  const slice = body.subarray(range.start, range.end + 1);
  reply.header('Content-Length', slice.length);
  if (range.status === 206) {
    reply.header('Content-Range', `bytes ${range.start}-${range.end}/${body.length}`);
    return reply.code(206).send(slice);
  }
  return reply.code(200).send(slice);
}

export async function sendAudio(
  request: FastifyRequest,
  reply: FastifyReply,
  source: string,
  result: PlayUrlResult,
): Promise<FastifyReply> {
  if (!result.playable || !result.url) {
    throw new HttpError(422, result.reason || '当前不可播放');
  }
  const rangeHeader = typeof request.headers.range === 'string' ? request.headers.range : undefined;
  if (result.url.startsWith('internal://')) {
    if (source === 'local' && result.url.startsWith('internal://local/')) {
      const filePath = localFilePath(result.url.slice('internal://local/'.length));
      if (!filePath) throw new HttpError(404, '找不到这个本地文件');
      const file = fs.readFileSync(filePath);
      const type = filePath.endsWith('.mp3')
        ? 'audio/mpeg'
        : filePath.endsWith('.flac')
          ? 'audio/flac'
          : filePath.endsWith('.ogg')
            ? 'audio/ogg'
            : filePath.endsWith('.m4a')
              ? 'audio/mp4'
              : 'audio/wav';
      return sendBuffer(reply, file, type, rangeHeader);
    }
    if (source !== 'demo' || !result.url.startsWith('internal://demo/')) {
      throw new HttpError(400, '不支持的内部音频地址');
    }
    const wav = demoWav(result.url.slice('internal://demo/'.length));
    if (!wav) throw new HttpError(404, '没有这首演示曲');
    return sendBuffer(reply, wav, 'audio/wav', rangeHeader);
  }
  if (!isAllowedPlayUrl(result.url, result.trustedOrigin)) {
    throw new HttpError(422, '播放地址无效或指向内网，已拒绝');
  }

  const controller = new AbortController();
  request.raw.on('close', () => controller.abort());
  const upstream = await fetchPublic(
    result.url,
    {
      'User-Agent': BROWSER_UA,
      ...result.headers,
      ...(rangeHeader ? { Range: rangeHeader } : {}),
    },
    controller.signal,
    result.trustedOrigin,
  );
  if (upstream.status !== 200 && upstream.status !== 206) {
    throw new HttpError(502, '音源音频拉取失败');
  }
  const type = upstream.headers.get('content-type') || 'audio/mpeg';
  reply.code(upstream.status);
  reply.header('Content-Type', type.startsWith('audio/') || type.startsWith('application/octet-stream') ? type : 'audio/mpeg');
  reply.header('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
  const length = upstream.headers.get('content-length');
  const contentRange = upstream.headers.get('content-range');
  if (length) reply.header('Content-Length', length);
  if (contentRange) reply.header('Content-Range', contentRange);
  if (!upstream.body) throw new HttpError(502, '音源没有返回音频数据');
  return reply.send(Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream));
}
