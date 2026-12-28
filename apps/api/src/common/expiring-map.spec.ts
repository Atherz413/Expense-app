import { ExpiringMap } from './expiring-map';

beforeEach(() => jest.useFakeTimers({ now: 0 }));
afterEach(() => jest.useRealTimers());

test('forgets a value when its time is up', () => {
  const map = new ExpiringMap<string>({ maxSize: 10, ttlMs: 1000 });
  map.set('a', 'x');
  jest.setSystemTime(999);
  expect(map.get('a')).toBe('x');
  jest.setSystemTime(1000);
  expect(map.get('a')).toBeUndefined();
});

test('setting again restarts the time', () => {
  const map = new ExpiringMap<string>({ maxSize: 10, ttlMs: 1000 });
  map.set('a', 'x');
  jest.setSystemTime(900);
  map.set('a', 'y');
  jest.setSystemTime(1500);
  expect(map.get('a')).toBe('y');
});

test('never holds more than its size, dropping the oldest first', () => {
  const map = new ExpiringMap<number>({ maxSize: 3, ttlMs: 1000 });
  for (let index = 0; index < 100; index += 1) map.set(`key-${index}`, index);
  expect(map.size).toBe(3);
  expect(map.get('key-96')).toBeUndefined();
  expect(map.get('key-97')).toBe(97);
});

test('clears expired values that nobody asks for again', () => {
  const map = new ExpiringMap<number>({ maxSize: 100, ttlMs: 1000 });
  for (let index = 0; index < 50; index += 1) map.set(`old-${index}`, index);
  jest.setSystemTime(2000);
  map.set('new', 1);
  expect(map.size).toBe(1);
});
