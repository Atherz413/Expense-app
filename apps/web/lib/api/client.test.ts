import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getAccessToken, renewAccessToken, SessionEndedError } from './access-token';
import { apiClient } from './client';

vi.mock('./access-token', async (load) => ({
  ...(await load<typeof import('./access-token')>()),
  getAccessToken: vi.fn(),
  renewAccessToken: vi.fn(),
}));

const ITEM = '/recurring/0193d7a0-0000-7000-8000-000000000001';
const assign = vi.fn();
const openPage = (pathname: string, search = '') =>
  vi.stubGlobal('location', { ...window.location, pathname, search, assign });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getAccessToken).mockRejectedValue(new SessionEndedError());
});
afterEach(() => vi.unstubAllGlobals());

test('an ended session on a recurring item comes back to it after login', async () => {
  openPage(ITEM, '?openExternalBrowser=1');
  await expect(apiClient.get('/recurring-items/1')).rejects.toBeInstanceOf(SessionEndedError);
  expect(assign).toHaveBeenCalledExactlyOnceWith(`/login?next=${ITEM}`);
});

test('a refresh token that the api refuses comes back to the page too', async () => {
  openPage(ITEM);
  vi.mocked(getAccessToken).mockResolvedValue('old');
  vi.mocked(renewAccessToken).mockRejectedValue(new SessionEndedError());
  const refused = { config: { headers: {} }, response: { status: 401 } };
  const adapter = () => Promise.reject(Object.assign(new Error('401'), refused));
  await expect(apiClient.get('/recurring-items/1', { adapter })).rejects.toBeInstanceOf(
    SessionEndedError,
  );
  expect(assign).toHaveBeenCalledExactlyOnceWith(`/login?next=${ITEM}`);
});

test('an ended session on any other page goes to the plain login page', async () => {
  openPage('/history');
  await expect(apiClient.get('/transactions')).rejects.toBeInstanceOf(SessionEndedError);
  expect(assign).toHaveBeenCalledExactlyOnceWith('/login');
});

test('a server problem does not send the user to login', async () => {
  openPage(ITEM);
  vi.mocked(getAccessToken).mockRejectedValue(new Error('503'));
  await expect(apiClient.get('/recurring-items/1')).rejects.toThrow('503');
  expect(assign).not.toHaveBeenCalled();
});
