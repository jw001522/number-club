import { refreshStatus, refreshTeam } from '../../../lib/refresh';

export const dynamic = 'force-dynamic';
const respond = (body: unknown, status=200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
export async function GET() {
  try { return respond(await refreshStatus()); }
  catch { return respond({error:'명단 갱신 상태를 확인할 수 없습니다.'},503); }
}
export async function POST(request: Request) {
  // This endpoint refreshes a public cache from a fixed official source. It accepts
  // only a team code, never user-provided players or URLs. Daily locks bound work.
  try {
    const text=await request.text();
    if(text.length>100) return respond({error:'요청이 너무 큽니다.'},400);
    const body=JSON.parse(text);
    if(typeof body.team!=='string') return respond({error:'구단 코드가 필요합니다.'},400);
    return respond(await refreshTeam(body.team));
  } catch(e) {
    return respond({error:e instanceof Error?e.message:'명단 갱신 실패. 이전 명단은 유지됩니다.'},503);
  }
}
