import { healthPayload } from '../../backend/health.js';

export default async function handler() {
  return new Response(JSON.stringify(healthPayload()), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
