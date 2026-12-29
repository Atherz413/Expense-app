import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AuthSession } from '@expense/shared';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, fromIp } from './support/app';
import {
  exampleOf,
  fieldsWithoutExample,
  type OpenApiDocument,
  type Operation,
} from './support/openapi';
import { truncateAll } from './support/prisma';

const PUBLIC = [
  'POST /auth/sign-up',
  'POST /auth/login',
  'POST /auth/refresh',
  'POST /auth/logout',
  'POST /line/webhook',
  'GET /health',
];
const NOT_LIMITED = ['POST /line/webhook', 'GET /health'];

let app: NestExpressApplication;
let document: OpenApiDocument;
let operations: [string, Operation][];

beforeAll(async () => {
  app = await createTestApp();
  await truncateAll(app.get(PrismaService));
  const response = await request(app.getHttpServer()).get('/docs-json').set(fromIp('10.9.0.1'));
  document = response.body as OpenApiDocument;
  operations = Object.entries(document.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]): [string, Operation] => [
      `${method.toUpperCase()} ${path}`,
      operation,
    ]),
  );
});
afterAll(() => app.close());

/** ชื่อ endpoint ที่ไม่ผ่าน จะได้เห็นครบในครั้งเดียว */
const failing = (check: (operation: Operation, name: string) => boolean) =>
  operations.filter(([name, operation]) => !check(operation, name)).map(([name]) => name);

const isSuccess = (status: string) => status.startsWith('2');

test('every endpoint is in the document with a summary and a success response', () => {
  expect(operations.length).toBeGreaterThanOrEqual(54);
  expect(failing(({ summary }) => Boolean(summary))).toEqual([]);
  expect(failing(({ responses }) => Object.keys(responses).some(isSuccess))).toEqual([]);
});

test('only the public endpoints work without a token, the rest explain 401 and 403', () => {
  expect(failing(({ security }) => security?.some((item) => 'bearer' in item) ?? false)).toEqual(
    expect.arrayContaining(PUBLIC),
  );
  expect(failing(({ security }, name) => Boolean(security) || PUBLIC.includes(name))).toEqual([]);
  expect(failing(({ responses }, name) => '401' in responses || PUBLIC.includes(name))).toEqual([]);
  // /auth/me ใช้ได้ทั้งสอง role
  const anyRole = [...PUBLIC, 'GET /auth/me'];
  expect(failing(({ responses }, name) => '403' in responses || anyRole.includes(name))).toEqual(
    [],
  );
});

test('every rate limited endpoint documents 429', () => {
  expect(
    failing(({ responses }, name) => '429' in responses || NOT_LIMITED.includes(name)),
  ).toEqual([]);
});

test('everything that reads input documents 400', () => {
  const readsInput = ({ requestBody, parameters = [] }: Operation) =>
    Boolean(requestBody) || parameters.some((parameter) => parameter.in !== 'header');
  // webhook ไม่ตอบ 400: event ที่ไม่รู้จักถูกข้าม (LINE จะได้ไม่ส่งซ้ำ)
  const isWebhook = (name: string) => name === 'POST /line/webhook';
  expect(
    failing((operation, name) =>
      readsInput(operation) ? '400' in operation.responses || isWebhook(name) : true,
    ),
  ).toEqual([]);
});

test('every endpoint that takes a body describes it, with examples', () => {
  const withoutBody = failing(
    ({ requestBody }, name) => !/^(POST|PUT|PATCH)/.test(name) || Boolean(requestBody),
  );
  // คำสั่งที่ไม่มี body จริงๆ
  expect(withoutBody.sort()).toEqual([
    'POST /admin/users/{id}/activate',
    'POST /admin/users/{id}/suspend',
    'POST /line/link-code',
    'POST /receipts/{id}/retry',
    'POST /recurring-occurrences/{id}/not-charged',
    'POST /recurring-occurrences/{id}/skip',
  ]);
  const missing = operations.flatMap(([name, { requestBody }]) => {
    // ไฟล์รูปใส่ตัวอย่างไม่ได้ และตั้งใจไม่เติม id ให้ (receipt-upload.db-spec.ts)
    const schema = requestBody?.content['application/json']?.schema;
    return schema ? fieldsWithoutExample(schema).map((field) => `${name} ${field}`) : [];
  });
  expect(missing).toEqual([]);
});

test('every JSON response has examples', () => {
  const missing = operations.flatMap(([name, { responses }]) =>
    Object.entries(responses).flatMap(([status, { content }]) => {
      const schema = content?.['application/json']?.schema;
      if (!schema) return isSuccess(status) && status !== '204' ? [`${name} ${status}`] : [];
      return fieldsWithoutExample(schema, status).map((field) => `${name} ${field}`);
    }),
  );
  // LINE ดูแค่สถานะ 200 ไม่อ่าน body
  expect(missing).toEqual(['POST /line/webhook 200']);
});

test('every parameter has an example, a description or fixed choices', () => {
  const missing = operations.flatMap(([name, { parameters = [] }]) =>
    parameters
      .filter(({ description, schema = {} }) => !description && !schema.enum)
      .filter(({ schema = {} }) => fieldsWithoutExample(schema).length > 0)
      .map((parameter) => `${name} ${parameter.name}`),
  );
  expect(missing).toEqual([]);
});

test('no real data: every address is made up', () => {
  const text = JSON.stringify(document);
  const emails = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
  expect(emails.length).toBeGreaterThan(0);
  expect(emails.filter((email) => !email.endsWith('@example.com'))).toEqual([]);
  expect(text).not.toMatch(/sk-ant-|postgres(ql)?:\/\//);
});

test('the examples work when pressed as they are', async () => {
  const send = (path: string, token = '') => {
    const schema = document.paths[path]!.post!.requestBody!.content['application/json']!.schema;
    return request(app.getHttpServer())
      .post(path)
      .set({ ...fromIp('10.9.0.2'), authorization: `Bearer ${token}` })
      .send(exampleOf(schema) as object);
  };
  const signUp = await send('/auth/sign-up').expect(201);
  const { accessToken } = signUp.body as AuthSession;
  await send('/auth/login').expect(200);
  await send('/categories', accessToken).expect(201);
  await send('/payment-channels', accessToken).expect(201);
});
