export type TestResourceKind = 'course' | 'session';

export interface TestResource {
  kind: TestResourceKind;
  id: string;
}

const CREATED_BY: Record<string, TestResourceKind> = {
  '/api/courses': 'course',
  '/api/practice-sessions': 'session',
  '/api/practice-assignments': 'session',
};

export const CREATE_PATHS = Object.keys(CREATED_BY);

export function createdResource(
  method: string,
  path: string,
  status: number,
  body: unknown,
): TestResource | undefined {
  const kind = CREATED_BY[path];
  if (method !== 'POST' || status !== 201 || kind === undefined)
    return undefined;
  const id = (body as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? { kind, id } : undefined;
}
