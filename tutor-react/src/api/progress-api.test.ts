import { call, recordRequests } from '../test/api';
import { progressApi } from './progress-api';

describe('progressApi', () => {
  it('calls the mastery and progress endpoints', async () => {
    const recorded = recordRequests();

    await progressApi.mastery('s1', 'c1');
    await progressApi.student('s1', 'c1');
    await progressApi.course('c1');

    expect(call(recorded, 0)).toMatchObject({
      path: '/api/students/s1/mastery',
      query: { courseId: 'c1' },
    });
    expect(call(recorded, 1)).toMatchObject({
      path: '/api/students/s1/progress',
      query: { courseId: 'c1' },
    });
    expect(call(recorded, 2)).toMatchObject({
      path: '/api/courses/c1/progress',
      query: {},
    });
  });
});
