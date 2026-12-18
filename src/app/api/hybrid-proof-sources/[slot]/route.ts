import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { proofSlots } from '@/components/hybrid/hybridSlots';

// Package the saved slot exports with the app so a fresh browser can show the boards.
export const dynamic = 'force-static';
export function generateStaticParams() {
  return proofSlots.map(({ id }) => ({ slot: id }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slot: string }> }) {
  const { slot } = await params;
  if (!proofSlots.some(item => item.id === slot)) return new Response(null, { status: 404 });
  const directory = path.join(process.cwd(), 'hybrid-library', 'slots', slot);
  try {
    const files = await readdir(directory);
    const metadata = JSON.parse(await readFile(path.join(directory, 'ruleset.json'), 'utf8'));
    const objName = files.find(name => name === metadata.source) ?? files.find(name => name.endsWith('.obj'));
    if (!objName) return Response.json(null);
    return Response.json({ ...metadata, obj: await readFile(path.join(directory, objName), 'utf8') });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return Response.json(null);
    throw error;
  }
}
