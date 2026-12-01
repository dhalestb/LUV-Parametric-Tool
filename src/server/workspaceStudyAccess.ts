import {createHash, randomBytes} from 'node:crypto';
import type {NextRequest} from 'next/server';
import {canAccessSiteWorker} from '../app/experiment/site-polygon-morphogenesis/workerAccess';

export const workspacePrivateHeaders = {'Cache-Control': 'private, no-store'};
export type WorkspaceAccess = {owner: string | null; legacy: boolean};

async function canReadLegacy(req: NextRequest) {
  if (canAccessSiteWorker(req)) return true;
  if (process.env.VERCEL !== '1' || process.env.VERCEL_ENV === 'production') return false;
  const host = req.headers.get('host');
  if (!host || ![process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].includes(host)) return false;
  try {
    const probe = await fetch(new URL('/api/amphitheater', 'https://' + host), {
      headers: {Accept: 'application/json', 'x-luv-workspace-protection-check': '1'},
      credentials: 'omit', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    return probe.status === 401 && (await probe.json())?.protection?.vercel_auth_enabled === true;
  } catch {
    return false;
  }
}

export async function workspaceStudyAccess(req: NextRequest): Promise<WorkspaceAccess | Response> {
  const deny = () => Response.json({error: 'Use this site to access private Workspace studies.'},
    {status: 403, headers: workspacePrivateHeaders});
  if (req.headers.has('x-luv-workspace-protection-check')) return deny();
  const origin = req.headers.get('origin');
  const expectedOrigin = req.nextUrl.protocol + '//' + (req.headers.get('host') ?? req.nextUrl.host);
  if ((origin !== null || req.method === 'POST') && origin !== expectedOrigin) return deny();

  const secure = req.nextUrl.protocol === 'https:';
  if (process.env.VERCEL && !secure) return deny();
  const name = secure ? '__Host-luv-workspace' : 'luv-workspace-local';
  const supplied = req.cookies.get(name)?.value;
  const secret = supplied && /^[a-f0-9]{64}$/.test(supplied) ? supplied : null;
  if (req.method === 'GET' && req.headers.get('x-luv-workspace-session') === 'initialize') {
    const headers: Record<string, string> = {...workspacePrivateHeaders};
    if (!secret) headers['Set-Cookie'] =
      `${name}=${randomBytes(32).toString('hex')}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
    return new Response(null, {status: 204, headers});
  }
  if (!secret && req.method === 'POST') return Response.json({
    error: 'Allow this site’s cookies to save private Workspace studies.', code: 'WORKSPACE_VISITOR_COOKIE_REQUIRED',
  }, {status: 428, headers: workspacePrivateHeaders});
  return {
    owner: secret ? createHash('sha256').update(secret).digest('hex') : null,
    legacy: await canReadLegacy(req),
  };
}
