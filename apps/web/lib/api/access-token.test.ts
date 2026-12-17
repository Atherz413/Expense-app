import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const fetchMock = vi.fn<typeof fetch>();
const tokenFor = (minutes: number, accessToken = 'token') =>
  Response.json({
    accessToken,
    accessTokenExpiresAt: new Date(Date.now() + minutes * 60_000).toISOString(),
  });

let tokens: typeof import('./access-token');
beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock);
  vi.resetModules();
  tokens = await import('./access-token');
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

test('requests made at the same time share one call', async () => {
  fetchMock.mockImplementation(() => Promise.resolve(tokenFor(15)));
  const results = await Promise.all([tokens.getAccessToken(), tokens.getAccessToken()]);
  expect(results).toEqual(['token', 'token']);
  await tokens.getAccessToken();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('asks again when the token is about to expire', async () => {
  fetchMock.mockResolvedValueOnce(tokenFor(0.2, 'old')).mockResolvedValueOnce(tokenFor(15, 'new'));
  expect(await tokens.getAccessToken()).toBe('old');
  expect(await tokens.getAccessToken()).toBe('new');
});

test('tells an ended session apart from a server problem', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
  await expect(tokens.getAccessToken()).rejects.toBeInstanceOf(tokens.SessionEndedError);
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(tokens.getAccessToken()).rejects.not.toBeInstanceOf(tokens.SessionEndedError);
  fetchMock.mockResolvedValueOnce(tokenFor(15));
  expect(await tokens.getAccessToken()).toBe('token');
});
