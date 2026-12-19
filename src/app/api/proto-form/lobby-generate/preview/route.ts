import {randomUUID} from 'node:crypto';
import {recreateContinuousHall} from '@/server/recreateContinuousHall';

export const runtime='nodejs';
export const maxDuration=180;
export async function POST(req: Request) {
  try {
    const body=await req.text();
    if(body.length>2_000_000)return Response.json({error:'Preview settings exceed 2 MB.'},{status:413});
    const result=await recreateContinuousHall(randomUUID(),undefined,undefined,JSON.parse(body),req.signal);
    return Response.json(result,{headers:{'Cache-Control':'no-store'}});
  } catch(e) {
    return Response.json({error:e instanceof Error?e.message:'Could not preview the hall.'},{status:422});
  }
}
