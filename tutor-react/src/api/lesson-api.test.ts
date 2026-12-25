import { call, recordRequests } from '../test/api';
import { lessonApi } from './lesson-api';

describe('lessonApi', () => {
  it('calls the lesson endpoints', async () => {
    const recorded = recordRequests();
    const fields = {
      title: 'How plants make food',
      topicId: 't1',
      bodyMarkdown: '# Plants',
    };

    await lessonApi.list('c1');
    await lessonApi.reviewQueue(1);
    await lessonApi.get('l1');
    await lessonApi.create('c1', fields);
    await lessonApi.update('l1', fields);
    await lessonApi.transition('l1', 'request-changes', 'Add a diagram.');
    await lessonApi.transition('l1', 'publish');

    expect(call(recorded, 0)).toMatchObject({
      path: '/api/courses/c1/lessons',
      query: { page: '0' },
    });
    expect(call(recorded, 1)).toMatchObject({
      path: '/api/lessons',
      query: { status: 'IN_REVIEW', page: '1' },
    });
    expect(call(recorded, 2)).toMatchObject({
      method: 'GET',
      path: '/api/lessons/l1',
    });
    expect(call(recorded, 3)).toMatchObject({
      method: 'POST',
      path: '/api/courses/c1/lessons',
      body: fields,
    });
    expect(call(recorded, 4)).toMatchObject({
      method: 'PUT',
      path: '/api/lessons/l1',
      body: fields,
    });
    expect(call(recorded, 5)).toMatchObject({
      path: '/api/lessons/l1/request-changes',
      body: { comment: 'Add a diagram.' },
    });
    expect(call(recorded, 6)).toMatchObject({
      path: '/api/lessons/l1/publish',
      body: null,
    });
  });
});
