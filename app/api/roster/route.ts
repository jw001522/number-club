import { readRoster, errorResponse } from '@/lib/game-server';
export async function GET() {
  try { return Response.json(await readRoster(), { headers: { 'Cache-Control': 'no-store' } }); }
  catch (error) { return errorResponse(error); }
}
