import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '../src/app/api/auth/login/route';
import { POST as upload } from '../src/app/api/import/route';
import { GET as manual } from '../src/app/api/man/route';
import { GET as entry } from '../src/app/api/man/[cmd]/route';
import { POST as progress } from '../src/app/api/progress/route';
import { POST as flag } from '../src/app/api/progress/flag/route';

afterEach(() => vi.unstubAllEnvs());

describe('Release authentication', () => {
  it('uses APP_PIN and requires production signing configuration', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_PIN', 'local-acceptance-pin');
    vi.stubEnv('APP_PASSWORD', '');
    const request = () => new NextRequest('http://localhost/api/auth/login', {
      method: 'POST', body: JSON.stringify({ password: 'local-acceptance-pin' }),
    });
    vi.stubEnv('SESSION_SECRET', '');
    expect((await login(request())).status).toBe(401);
    vi.stubEnv('SESSION_SECRET', 'local-acceptance-signing-secret');
    expect((await login(request())).status).toBe(200);
  });

  it('rejects missing deployment PIN configuration', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SESSION_SECRET', 'local-acceptance-signing-secret');
    vi.stubEnv('APP_PIN', '');
    vi.stubEnv('APP_PASSWORD', '');
    const request = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST', body: JSON.stringify({ password: 'havaianas' }),
    });
    expect((await login(request)).status).toBe(401);
  });

  it.each(['', 'netdrill_session=invalid'])('rejects unsigned legacy API requests (%s)', async (cookie) => {
    const req = new NextRequest('http://localhost/api/legacy-probe', { headers: { cookie } });
    const results = await Promise.all([upload(req), manual(req), entry(req, { params: Promise.resolve({ cmd: 'linux.ss' }) }), progress(req), flag(req)]);
    expect(results.map(({ status }) => status)).toEqual([401, 401, 401, 401, 401]);
  });
});
