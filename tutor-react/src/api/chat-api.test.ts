import { HttpResponse } from 'msw';
import { call, recordRequests } from '../test/api';
import { chatApi } from './chat-api';

describe('chatApi', () => {
  it('calls the conversation endpoints', async () => {
    const recorded = recordRequests();

    await chatApi.list();
    await chatApi.create('c1');
    await chatApi.history('k1');
    await chatApi.delete('k1');

    expect(call(recorded, 0)).toMatchObject({
      method: 'GET',
      path: '/api/chat/conversations',
    });
    expect(call(recorded, 1)).toMatchObject({
      method: 'POST',
      body: { courseId: 'c1' },
    });
    expect(call(recorded, 2)).toMatchObject({
      path: '/api/chat/conversations/k1/messages',
    });
    expect(call(recorded, 3)).toMatchObject({
      method: 'DELETE',
      path: '/api/chat/conversations/k1',
    });
  });

  it('posts a message and yields only chat events', async () => {
    const recorded = recordRequests(
      () =>
        new HttpResponse(
          'event: token\ndata: {"text":"Chloro"}\n\n' +
            'event: ping\ndata: {}\n\n' +
            'event: done\ndata: {"sources":[{"lessonId":"l1","lessonTitle":"How plants make food"}]}\n\n',
        ),
    );
    const events = [];

    for await (const event of chatApi.send(
      'k1',
      'Why are leaves green?',
      new AbortController().signal,
    )) {
      events.push(event);
    }

    expect(call(recorded)).toMatchObject({
      method: 'POST',
      path: '/api/chat/conversations/k1/messages',
      body: { text: 'Why are leaves green?' },
    });
    expect(events).toEqual([
      { event: 'token', data: { text: 'Chloro' } },
      {
        event: 'done',
        data: {
          sources: [{ lessonId: 'l1', lessonTitle: 'How plants make food' }],
        },
      },
    ]);
  });
});
