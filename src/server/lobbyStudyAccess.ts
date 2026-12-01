import {canAccessSiteWorker, isLocalRequest} from '../app/experiment/site-polygon-morphogenesis/workerAccess';
import {createHash, randomBytes} from 'node:crypto';
import type {NextRequest} from 'next/server';
import type {LobbyCollection} from './lobbyStudyStorage';

export const privateHeaders = {'Cache-Control': 'private, no-store'};
const visitorCookie = '__Host-luv-lobby';
export async function lobbyStudyAccess(req: NextRequest): Promise<LobbyCollection | Response> {
  if (!isLocalRequest(req) && canAccessSiteWorker(req)) return {kind: 'shared'};
  const secure = req.nextUrl.protocol === 'https:';
  if (process.env.VERCEL && !secure) return Response.json({error: 'HTTPS required.'}, {status: 403, headers: privateHeaders});
  const name = secure ? visitorCookie : 'luv-lobby-local';
  const initialize = req.method === 'GET' && req.headers.get('x-luv-lobby-session') === 'initialize';
  return visitorAccess(req, initialize, req.cookies.get(name)?.value, name, secure);
}

function visitorAccess(req: NextRequest, initialize: boolean, supplied: string | undefined, name: string, secure: boolean): LobbyCollection | Response {
  const origin = req.headers.get('origin');
  if ((origin !== null || req.method === 'POST') && origin !== req.nextUrl.protocol + '//' + req.headers.get('host')) {
    return Response.json({error: 'Use this site to access private Lobby studies.'}, {status: 403, headers: privateHeaders});
  }
  const headers: Record<string, string> = {...privateHeaders};
  const secret = supplied && /^[a-f0-9]{64}$/.test(supplied) ? supplied : null;
  if (initialize) {
    if (!secret) headers['Set-Cookie'] = `${name}=${randomBytes(32).toString('hex')}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
    return new Response(null, {status: 204, headers});
  }
  if (!secret) {
    // List and deep-link requests must never rotate the owner of an in-flight save.
    if (req.method === 'POST') return Response.json({
      error: 'Allow cookies on this site to save a private Lobby study.', code: 'LOBBY_VISITOR_COOKIE_REQUIRED',
    }, {status: 428, headers});
    if (req.nextUrl.searchParams.has('id')) return Response.json({error:'Generated study not found'}, {status:404, headers});
    return Response.json({studies:[], visibility:'visitor'}, {headers});
  }
  const owner = createHash('sha256').update(secret).digest('hex');
  return {kind: 'visitor', owner};
}

export async function lobbyAccessDenied(req: Request) {
  const denied = () => Response.json({error: 'Private Lobby studies require authorized access.'}, {status: 403, headers: privateHeaders});
  if (req.headers.has('x-luv-lobby-protection-check')) return denied();
  return !isLocalRequest(req) && canAccessSiteWorker(req) ? null : denied();
}
