import { call, recordRequests } from '../test/api';
import { questionApi } from './question-api';

describe('questionApi', () => {
  it('calls the question and generation endpoints', async () => {
    const recorded = recordRequests();
    const content = {
      type: 'SHORT' as const,
      difficulty: 2,
      stem: 'Why are leaves green?',
      options: null,
      correctOption: null,
      referenceAnswer: 'Chlorophyll reflects green light.',
      rubric: [{ criterion: 'Names chlorophyll', maxPoints: 2 }],
    };
    const generation = {
      lessonId: 'l1',
      topicId: 't1',
      type: 'MCQ' as const,
      difficulty: 3,
      count: 5,
    };

    await questionApi.list({
      courseId: 'c1',
      status: '',
      type: 'MCQ',
      page: 0,
    });
    await questionApi.create({
      ...content,
      courseId: 'c1',
      topicId: 't1',
      lessonId: null,
    });
    await questionApi.edit('q1', content);
    await questionApi.review('q1', 'reject', 'Off topic');
    await questionApi.review('q1', 'approve');
    await questionApi.start(generation);
    await questionApi.job('j1');

    expect(call(recorded, 0)).toMatchObject({
      path: '/api/questions',
      query: { courseId: 'c1', type: 'MCQ', page: '0' },
    });
    expect(call(recorded, 1)).toMatchObject({
      method: 'POST',
      path: '/api/questions',
    });
    expect(call(recorded, 2)).toMatchObject({
      method: 'PUT',
      path: '/api/questions/q1',
      body: content,
    });
    expect(call(recorded, 3)).toMatchObject({
      path: '/api/questions/q1/reject',
      body: { reason: 'Off topic' },
    });
    expect(call(recorded, 4)).toMatchObject({
      path: '/api/questions/q1/approve',
      body: null,
    });
    expect(call(recorded, 5)).toMatchObject({
      path: '/api/question-generation-jobs',
      body: generation,
    });
    expect(call(recorded, 6)).toMatchObject({
      method: 'GET',
      path: '/api/question-generation-jobs/j1',
    });
  });
});
