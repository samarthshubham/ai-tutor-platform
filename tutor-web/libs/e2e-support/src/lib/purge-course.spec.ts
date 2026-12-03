import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chainable } from '../../testing/cypress-stub';
import { apiRequestAs } from './api-client';
import { purgeJourneyCourse } from './purge-course';

vi.mock('./api-client', () => ({ apiRequestAs: vi.fn() }));

const course = '/api/courses/journey';
const title = 'e2e-demo-a123 Test course';
const firstPage = `${course}/lessons?size=100&page=0`;
const lastPage = `${course}/lessons?size=100&page=1`;

function useResponses(
  responses: Record<string, { status: number; body?: unknown }>,
) {
  vi.mocked(apiRequestAs).mockImplementation((_user, { method, path }) => {
    const response = responses[`${method} ${path}`];
    if (!response) throw new Error(`Unexpected request: ${method} ${path}`);
    return chainable(response) as unknown as ReturnType<typeof apiRequestAs>;
  });
}

describe('journey course cleanup', () => {
  beforeEach(() => vi.resetAllMocks());

  it('archives the exact matching course and its active lessons across pages using admin requests', () => {
    useResponses({
      [`GET ${course}`]: { status: 200, body: { title, status: 'ACTIVE' } },
      [`GET ${firstPage}`]: {
        status: 200,
        body: {
          totalPages: 2,
          content: [{ id: 'old', courseId: 'journey', status: 'ARCHIVED' }],
        },
      },
      [`GET ${lastPage}`]: {
        status: 200,
        body: {
          totalPages: 2,
          content: [{ id: 'latest', courseId: 'journey', status: 'PUBLISHED' }],
        },
      },
      'POST /api/lessons/latest/archive': { status: 200 },
      [`POST ${course}/archive`]: { status: 200 },
    });

    purgeJourneyCourse('journey', title);

    expect(vi.mocked(apiRequestAs).mock.calls).toEqual([
      ['admin1', { method: 'GET', path: course }],
      ['admin1', { method: 'GET', path: firstPage }],
      ['admin1', { method: 'GET', path: lastPage }],
      ['admin1', { method: 'POST', path: '/api/lessons/latest/archive' }],
      ['admin1', { method: 'POST', path: `${course}/archive` }],
    ]);
  });

  it('does not mutate a course without the exact generated title', () => {
    expect(() => purgeJourneyCourse('journey', 'Grade 8 Science')).toThrow(
      'prefixed journey course title',
    );
    expect(apiRequestAs).not.toHaveBeenCalled();
    useResponses({
      [`GET ${course}`]: {
        status: 200,
        body: { title: 'e2e-different-a123 Course', status: 'ACTIVE' },
      },
    });
    expect(() => purgeJourneyCourse('journey', title)).toThrow(
      'exact journey course',
    );
    expect(apiRequestAs).toHaveBeenCalledTimes(1);
  });

  it('rejects a lesson outside the requested course', () => {
    useResponses({
      [`GET ${course}`]: { status: 200, body: { title, status: 'ACTIVE' } },
      [`GET ${firstPage}`]: {
        status: 200,
        body: {
          totalPages: 1,
          content: [
            { id: 'other', courseId: 'elsewhere', status: 'PUBLISHED' },
          ],
        },
      },
    });
    expect(() => purgeJourneyCourse('journey', title)).toThrow(
      'lesson belongs to another course',
    );
    expect(apiRequestAs).toHaveBeenCalledTimes(2);
  });

  it('surfaces a failed course lookup', () => {
    useResponses({ [`GET ${course}`]: { status: 404 } });
    expect(() => purgeJourneyCourse('journey', title)).toThrow('HTTP 404');
    expect(apiRequestAs).toHaveBeenCalledTimes(1);
  });

  it('does not rearchive an already archived course', () => {
    useResponses({
      [`GET ${course}`]: { status: 200, body: { title, status: 'ARCHIVED' } },
      [`GET ${firstPage}`]: {
        status: 200,
        body: { totalPages: 0, content: [] },
      },
    });
    purgeJourneyCourse('journey', title);
    expect(apiRequestAs).toHaveBeenCalledTimes(2);
  });
});
