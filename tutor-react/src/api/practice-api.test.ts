import { http, HttpResponse } from 'msw';
import { call, recordRequests } from '../test/api';
import { server } from '../test/server';
import { practiceApi } from './practice-api';

describe('practiceApi', () => {
  it('calls the session and attempt endpoints', async () => {
    const recorded = recordRequests();
    const draft = { draftText: 'Light energy', selectedOption: null };
    const assignment = {
      studentId: 's1',
      courseId: 'c1',
      title: 'Follow-up',
      questionIds: ['q1'],
      dueAt: null,
    };

    await practiceApi.list({ studentId: 's1', status: 'GRADED' });
    await practiceApi.start({
      courseId: 'c1',
      questionCount: 5,
      mode: 'SELF',
      topicId: 't1',
    });
    await practiceApi.assign(assignment);
    await practiceApi.session('p1');
    await practiceApi.attempt('a1');
    await practiceApi.saveDraft('a1', draft);
    await practiceApi.submit('a1', draft);
    await practiceApi.submitAll('p1');
    await practiceApi.override('a1', {
      score: 80,
      feedback: 'Good reasoning.',
    });
    await practiceApi.regrade('a1');

    expect(
      recorded.map((request) => `${request.method} ${request.path}`),
    ).toEqual([
      'GET /api/practice-sessions',
      'POST /api/practice-sessions',
      'POST /api/practice-assignments',
      'GET /api/practice-sessions/p1',
      'GET /api/attempts/a1',
      'PUT /api/attempts/a1/draft',
      'POST /api/attempts/a1/submit',
      'POST /api/practice-sessions/p1/submit',
      'POST /api/attempts/a1/grade-override',
      'POST /api/attempts/a1/regrade',
    ]);
    expect(call(recorded, 0).query).toEqual({
      studentId: 's1',
      status: 'GRADED',
    });
    expect(call(recorded, 2).body).toEqual(assignment);
    expect(call(recorded, 5).body).toEqual(draft);
    expect(call(recorded, 6).body).toEqual({
      answerText: 'Light energy',
      selectedOption: null,
    });
    expect(call(recorded, 8).body).toEqual({
      score: 80,
      feedback: 'Good reasoning.',
    });
  });

  it('streams grading events for a session', async () => {
    server.use(
      http.get(
        '*/api/practice-sessions/p1/events',
        () =>
          new HttpResponse(
            'data: {"attemptId":"a1","status":"GRADED","score":75}\n\n',
          ),
      ),
    );
    const events = [];

    for await (const event of practiceApi.events(
      'p1',
      new AbortController().signal,
    )) {
      events.push(event.data);
    }

    expect(events).toEqual([{ attemptId: 'a1', status: 'GRADED', score: 75 }]);
  });
});
