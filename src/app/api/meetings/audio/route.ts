import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getWorkspaceSession } from '@/lib/workspaceSession';

const types = { mp3: 'audio/mpeg', wav: 'audio/wav', webm: 'audio/webm', mp4: 'audio/mp4' };

export async function GET(request: NextRequest) {
  const workspace = await getWorkspaceSession();
  if (!workspace) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const legacy = request.nextUrl.searchParams.get('legacy');
  const file = legacy ?? request.nextUrl.searchParams.get('file');
  if (!file || !/^live-[a-zA-Z0-9_-]+\.(mp3|wav|webm|mp4)$/.test(file)) return new Response(null, { status: 404 });
  const extension = file.split('.').pop() as keyof typeof types;
  const audioUrl = legacy ? '/uploads/' + file : '/api/meetings/audio?file=' + file;
  const meeting = await prisma.meeting.findFirst({
    where: { id: file.slice(5, -(extension.length + 1)), organizationId: workspace.organizationId, audioUrl },
    select: { id: true },
  });
  if (!meeting) return new Response(null, { status: 404 });
  const path = join(process.cwd(), legacy ? 'public/uploads' : 'private-audio', file);
  const info = await stat(path).catch(() => null);
  if (!info?.isFile() || !info.size) return new Response(null, { status: 404 });

  let start = 0;
  let end = info.size - 1;
  const range = request.headers.get('range');
  const headers = new Headers({ 'Accept-Ranges': 'bytes', 'Content-Type': types[extension], 'Cache-Control': 'private, no-store' });
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      if (match[1]) start = Number(match[1]);
      else start = Math.max(0, info.size - Number(match[2]));
      if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    }
    if (!match || (!match[1] && !match[2]) || start > end) {
      headers.set('Content-Range', `bytes */${info.size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${info.size}`);
  }
  headers.set('Content-Length', String(end - start + 1));
  const stream = Readable.toWeb(createReadStream(path, { start, end, signal: request.signal })) as ReadableStream<Uint8Array>;
  return new Response(stream, { status: range ? 206 : 200, headers });
}
