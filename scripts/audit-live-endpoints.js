const baseUrl = 'https://clover-production.jeevansurya560.workers.dev';
const headers = { 'x-user-id': '00000000-0000-0000-0000-000000000003' };

const endpoints = [
  '/',
  '/health',
  '/api/health',
  '/api/auth/me',
  '/api/auth/profiles',
  '/api/households/current',
  '/api/expenses',
  '/api/balances',
  '/api/settlements',
  '/api/shopping',
  '/api/chores',
  '/api/bills',
  '/api/polls',
  '/api/activity',
  '/api/analytics'
];

async function check() {
  console.log('Auditing endpoints on:', baseUrl);
  for (const ep of endpoints) {
    try {
      const res = await fetch(baseUrl + ep, { headers });
      const ct = res.headers.get('content-type') || '';
      let preview = '';
      if (ct.includes('json')) {
        const json = await res.json();
        preview = Object.keys(json).join(', ');
      } else {
        const text = await res.text();
        preview = 'len=' + text.length;
      }
      console.log(`${res.status} ${ep.padEnd(25)} -> ${preview}`);
    } catch (e) {
      console.error(`ERR ${ep}: ${e.message}`);
    }
  }
}
check();
