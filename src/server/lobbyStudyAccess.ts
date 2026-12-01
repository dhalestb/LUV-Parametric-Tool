import {canAccessSiteWorker} from '../app/experiment/site-polygon-morphogenesis/workerAccess';
import {createHash, randomBytes} from 'node:crypto';
import type {NextRequest} from 'next/server';
import type {LobbyCollection} from './lobbyStudyStorage';

export const privateHeaders = {'Cache-Control': 'private, no-store'};
const visitorCookie = '__Host-luv-lobby';
export async function lobbyStudyAccess(req: NextRequest): Promise<LobbyCollection | Response> {
  if (canAccessSiteWorker(req)) return {kind: 'shared'};
  const publicVisitors = process.env.VERCEL === '1' && process.env.VERCEL_ENV === 'production' &&
    process.env.LUV_SITE_REQUIRE_ACCESS !== '1';
  const initialize = req.method === 'GET' && req.headers.get('x-luv-lobby-session') === 'initialize';
  const supplied = req.cookies.get(visitorCookie)?.value;
  if (!publicVisitors) {
    const denied = await lobbyAccessDenied(req);
    if (denied) return denied;
    if (!initialize && !supplied) return {kind: 'shared'};
  }
  return visitorAccess(req, initialize, supplied);
}

function visitorAccess(req: NextRequest, initialize: boolean, supplied?: string): LobbyCollection | Response {
  const origin = req.headers.get('origin');
  if ((origin !== null || req.method === 'POST') && origin !== 'https://' + req.headers.get('host')) {
    return Response.json({error: 'Use this site to access private Lobby studies.'}, {status: 403, headers: privateHeaders});
  }
  const headers: Record<string, string> = {...privateHeaders};
  const secret = supplied && /^[a-f0-9]{64}$/.test(supplied) ? supplied : null;
  if (initialize) {
    if (!secret) headers['Set-Cookie'] = `${visitorCookie}=${randomBytes(32).toString('hex')}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;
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
  if (canAccessSiteWorker(req)) return null;
  if (process.env.VERCEL !== '1') return denied();

  const host = req.headers.get('host');
  if (!host || ![process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].includes(host)) return denied();
  const origin = req.headers.get('origin');
  if ((origin !== null || req.method === 'POST') && origin !== 'https://' + host) return denied();

  // Use the project's Deployment Protection challenge on the actual incoming host.
  // An unprotected deployment reaches the marker guard above, without accessing storage.
  try {
    const probe = await fetch(new URL(new URL(req.url).pathname, 'https://' + host), {
      headers: {Accept: 'application/json', 'x-luv-lobby-protection-check': '1'},
      credentials: 'omit', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    if (probe.status === 401 && (await probe.json())?.protection?.vercel_auth_enabled === true) return null;
  } catch { /* An unverifiable deployment cannot serve private studies. */ }
  return denied();
}
