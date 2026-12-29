/** ส่วนของ OpenAPI ที่ test ใช้ */
export type Schema = {
  type?: string;
  format?: string;
  enum?: unknown[];
  const?: unknown;
  example?: unknown;
  properties?: Record<string, Schema>;
  items?: Schema;
  anyOf?: Schema[];
  oneOf?: Schema[];
};
type Content = Record<string, { schema: Schema }>;
export type Operation = {
  summary?: string;
  security?: Record<string, string[]>[];
  parameters?: { name: string; in: string; description?: string; schema?: Schema }[];
  requestBody?: { content: Content };
  responses: Record<string, { description?: string; content?: Content }>;
};
export type OpenApiDocument = { paths: Record<string, Record<string, Operation>> };

/** ช่องที่ผู้อ่านเดาค่าไม่ได้เพราะไม่มีตัวอย่าง (enum, boolean และ null เดาได้จากชนิด) */
export function fieldsWithoutExample(schema: Schema, path = 'body'): string[] {
  if (schema.example !== undefined || schema.enum || schema.const !== undefined) return [];
  if (schema.type === 'boolean' || schema.type === 'null') return [];
  if (schema.properties) {
    return Object.entries(schema.properties).flatMap(([name, field]) =>
      fieldsWithoutExample(field, `${path}.${name}`),
    );
  }
  if (schema.items) return fieldsWithoutExample(schema.items, `${path}[]`);
  const choices = schema.anyOf ?? schema.oneOf;
  if (choices) return choices.flatMap((choice) => fieldsWithoutExample(choice, path));
  return [path];
}

/** ค่าที่ Swagger UI เติมให้ในช่อง body */
export function exampleOf(schema: Schema): unknown {
  if (schema.example !== undefined) return schema.example;
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[0];
  if (schema.properties) {
    return Object.fromEntries(
      Object.entries(schema.properties).map(([name, field]) => [name, exampleOf(field)]),
    );
  }
  const [choice] = schema.anyOf ?? schema.oneOf ?? [];
  return choice && exampleOf(choice);
}
