import { Body, Controller, Get, HttpException, Ip, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { apiErrorSchema, CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER } from '@expense/shared';
import request from 'supertest';
import { z } from 'zod';
import { Public } from '../src/common/auth-decorators';
import { AuthThrottle } from '../src/common/throttling';
import { createTestApp, fromIp } from './support/app';

const echoSchema = z.object({ name: z.string().min(1, 'กรุณากรอกชื่อ') });

@Public()
@Controller('probe')
class ProbeController {
  @Post('echo')
  echo(@Body({ schema: echoSchema }) body: z.infer<typeof echoSchema>) {
    return body;
  }

  @Get('crash')
  crash() {
    throw new Error('password is hunter2');
  }

  @Get('ip')
  ip(@Ip() ip: string) {
    return ip;
  }

  @Get('teapot')
  teapot() {
    throw new HttpException('custom', 418);
  }

  @AuthThrottle()
  @Post('strict-a')
  strictA() {}

  @AuthThrottle()
  @Post('strict-b')
  strictB() {}
}

let app: NestExpressApplication;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await createTestApp([ProbeController]);
});
afterAll(() => app.close());

describe('validation', () => {
  test('drops fields that are not in the schema', async () => {
    const response = await http().post('/probe/echo').send({ name: 'a', role: 'ADMIN' });
    expect(response.body).toEqual({ name: 'a' });
  });

  test('reports each invalid field', async () => {
    const response = await http().post('/probe/echo').send({ name: '' });
    expect(response.status).toBe(400);
    expect(apiErrorSchema.strict().parse(response.body)).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      message: 'ข้อมูลไม่ถูกต้อง',
      details: [{ path: 'name', message: 'กรุณากรอกชื่อ' }],
      path: '/probe/echo',
    });
  });
});

describe('error format', () => {
  test.each([
    ['unknown route', '/nope', 404, 'Not Found'],
    ['http exception', '/probe/teapot', 418, "I'm a Teapot"],
    ['unexpected error', '/probe/crash', 500, 'Internal Server Error'],
  ])('%s', async (_name, path, statusCode, error) => {
    const response = await http().get(path);
    expect(response.status).toBe(statusCode);
    expect(apiErrorSchema.strict().parse(response.body)).toMatchObject({ statusCode, error, path });
  });

  test('malformed JSON is a 400, not a 500', async () => {
    const response = await http()
      .post('/probe/echo')
      .set('content-type', 'application/json')
      .send('{"name":');
    expect(response.status).toBe(400);
    expect(apiErrorSchema.strict().safeParse(response.body).success).toBe(true);
  });

  test('an unexpected error does not leak its message or the query string', async () => {
    const response = await http().get('/probe/crash?token=abc');
    expect(JSON.stringify(response.body)).not.toMatch(/hunter2|abc/);
  });
});

test('internal headers never reach the log', async () => {
  const written: string[] = [];
  const spies = [process.stdout, process.stderr].map((stream) =>
    jest.spyOn(stream, 'write').mockImplementation((chunk) => {
      written.push(String(chunk));
      return true;
    }),
  );
  await http().get('/probe/crash?token=abc').set(fromIp('203.0.113.99'));
  spies.forEach((spy) => spy.mockRestore());

  const log = written.join('');
  expect(log).toContain('GET /probe/crash');
  expect(log).not.toContain(process.env.INTERNAL_API_SECRET);
  expect(log).not.toContain('203.0.113.99');
  expect(log).not.toContain('token=abc');
});

describe('rate limit', () => {
  const statuses = async (count: number, send: (index: number) => request.Test) => {
    const result: number[] = [];
    for (let index = 0; index < count; index++) result.push((await send(index)).status);
    return result;
  };
  const countOf429 = (list: number[]) => list.filter((status) => status === 429).length;

  test('100 requests per minute per IP, shared by every route', async () => {
    const routes = ['/probe/teapot', '/probe/crash'];
    const list = await statuses(101, (index) =>
      http()
        .get(routes[index % 2] ?? '')
        .set(fromIp('203.0.113.1')),
    );
    expect(countOf429(list)).toBe(1);
    expect(list.at(-1)).toBe(429);
    expect((await http().get('/probe/teapot').set(fromIp('203.0.113.2'))).status).toBe(418);
  });

  test('login and sign-up share 10 requests per minute per IP', async () => {
    const routes = ['/probe/strict-a', '/probe/strict-b'];
    const list = await statuses(11, (index) =>
      http()
        .post(routes[index % 2] ?? '')
        .set(fromIp('203.0.113.3')),
    );
    expect(countOf429(list)).toBe(1);
    expect((await http().post('/probe/strict-a').set(fromIp('203.0.113.4'))).status).toBe(201);
  });

  test('a wrong secret cannot choose its own IP', async () => {
    const list = await statuses(11, (index) =>
      http()
        .post('/probe/strict-a')
        .set({ [INTERNAL_SECRET_HEADER]: 'guess', [CLIENT_IP_HEADER]: `198.51.100.${index}` }),
    );
    expect(countOf429(list)).toBe(1);
    const limited = await http().post('/probe/strict-a');
    expect(apiErrorSchema.strict().parse(limited.body).error).toBe('Too Many Requests');
  });
});

test('x-forwarded-for is ignored unless a proxy is trusted', async () => {
  const response = await http().get('/probe/ip').set('x-forwarded-for', '198.51.100.9');
  expect(response.text).not.toBe('198.51.100.9');
  app.set('trust proxy', 1);
  const trusted = await http().get('/probe/ip').set('x-forwarded-for', '198.51.100.9');
  app.set('trust proxy', 0);
  expect(trusted.text).toBe('198.51.100.9');
});

describe('browser protection', () => {
  test('only the web origin is allowed', async () => {
    const allowed = await http()
      .get('/probe/teapot')
      .set('origin', process.env.WEB_ORIGIN ?? '');
    expect(allowed.headers['access-control-allow-origin']).toBe(process.env.WEB_ORIGIN);
    const other = await http().get('/probe/teapot').set('origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });

  test('helmet headers are set', async () => {
    const response = await http().get('/probe/teapot');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});

test('Swagger shows the schema of a Zod body', async () => {
  const response = await http().get('/docs-json');
  const { paths } = response.body as {
    paths: Record<string, { post: { requestBody: { content: Record<string, unknown> } } }>;
  };
  expect(paths['/probe/echo']?.post.requestBody.content['application/json']).toMatchObject({
    schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  });
});
