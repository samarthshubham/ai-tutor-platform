import { describe, expect, it } from 'vitest';
import { createdResource } from './test-resources';

describe('created test resources', () => {
  it('recognises courses, sessions and assignments created with 201', () => {
    expect(createdResource('POST', '/api/courses', 201, { id: 'c' })).toEqual({
      kind: 'course',
      id: 'c',
    });
    expect(
      createdResource('POST', '/api/practice-sessions', 201, { id: 's' }),
    ).toEqual({ kind: 'session', id: 's' });
    expect(
      createdResource('POST', '/api/practice-assignments', 201, { id: 'a' }),
    ).toEqual({ kind: 'session', id: 'a' });
  });

  it('ignores reads, failures, other paths and bodies without an id', () => {
    expect(
      createdResource('GET', '/api/courses', 200, { id: 'c' }),
    ).toBeUndefined();
    expect(
      createdResource('POST', '/api/courses', 409, { id: 'c' }),
    ).toBeUndefined();
    expect(
      createdResource('POST', '/api/courses/c/topics', 201, { id: 't' }),
    ).toBeUndefined();
    expect(createdResource('POST', '/api/courses', 201, null)).toBeUndefined();
    expect(
      createdResource('POST', '/api/courses', 201, { id: 7 }),
    ).toBeUndefined();
  });
});
