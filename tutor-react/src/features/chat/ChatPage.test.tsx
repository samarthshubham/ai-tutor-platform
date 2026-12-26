import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { ChatConversation, ChatMessage, Course } from '../../api/models';
import { course, pageOf } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { ChatPage } from './ChatPage';

const conversation: ChatConversation = {
  id: 'ch-1',
  courseId: 'c-1',
  title: 'Why are leaves green?',
  createdAt: '2026-12-20T10:00:00Z',
};

function sse(...events: string[]) {
  const encoder = new TextEncoder();
  return new HttpResponse(
    new ReadableStream({
      start(controller) {
        events.forEach((event) => controller.enqueue(encoder.encode(event)));
        controller.close();
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream' } },
  );
}

const token = (text: string) =>
  `event: token\ndata: ${JSON.stringify({ text })}\n\n`;
const done = `event: done\ndata: ${JSON.stringify({ sources: [{ lessonId: 'l-1', lessonTitle: 'How plants make food' }] })}\n\n`;

function serve({
  courses = [course()] as Course[],
  conversations = [conversation],
  history = [] as ChatMessage[],
  reply = () =>
    sse(token('Chlorophyll '), token('reflects green light.'), done),
} = {}) {
  const sent: unknown[] = [];
  const created: unknown[] = [];
  let list = [...conversations];
  server.use(
    http.get('*/api/courses', () => HttpResponse.json(pageOf(courses))),
    http.get('*/api/chat/conversations', () => HttpResponse.json(list)),
    http.post('*/api/chat/conversations', async ({ request }) => {
      created.push(await request.json());
      const next = { ...conversation, id: 'ch-2', title: 'New conversation' };
      list = [next, ...list];
      return HttpResponse.json(next, { status: 201 });
    }),
    http.get('*/api/chat/conversations/:id/messages', () =>
      HttpResponse.json(history),
    ),
    http.post('*/api/chat/conversations/:id/messages', async ({ request }) => {
      sent.push(await request.json());
      return reply();
    }),
    http.delete('*/api/chat/conversations/ch-1', () => {
      list = list.filter(({ id }) => id !== 'ch-1');
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { sent, created };
}

function renderChat(path = '/chat/ch-1') {
  return renderRoutes(
    [
      { path: '/chat/:conversationId?', element: <ChatPage /> },
      { path: '/lessons/:lessonId', element: <h1>Lesson</h1> },
    ],
    { user: demoUser('STUDENT'), initialEntries: [path] },
  );
}

const messageBox = () => screen.getByRole('textbox', { name: 'Message' });

describe('ChatPage', () => {
  it('streams a reply with sources and announces it', async () => {
    const api = serve();
    renderChat();

    expect(await screen.findByText('No messages yet')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Why are leaves green?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Why are leaves green\?/ }),
    ).toHaveAttribute('aria-current', 'page');
    await userEvent.type(messageBox(), 'Why are leaves green?{Enter}');

    const reply = await within(
      screen.getByRole('region', { name: 'Messages' }),
    ).findByText('Chlorophyll reflects green light.');
    expect(reply.closest('article')).toHaveAccessibleName('Tutor');
    const sources = screen.getByRole('list', { name: 'Sources' });
    expect(
      within(sources).getByRole('link', { name: 'How plants make food' }),
    ).toHaveAttribute('href', '/lessons/l-1');
    expect(screen.getByText('You:', { exact: false })).toBeInTheDocument();
    expect(api.sent).toEqual([{ text: 'Why are leaves green?' }]);
    expect(messageBox()).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Send' })).toHaveFocus();
  });

  it('shows a finished exchange once even when the history changes on the server', async () => {
    let historyReads = 0;
    serve();
    server.use(
      http.get('*/api/chat/conversations/:id/messages', () => {
        historyReads += 1;
        return HttpResponse.json(
          historyReads === 1
            ? []
            : [
                {
                  role: 'USER',
                  text: 'Why?',
                  createdAt: '2026-12-20T10:00:00Z',
                },
                {
                  role: 'ASSISTANT',
                  text: 'Chlorophyll reflects green light.',
                  createdAt: '2026-12-20T10:00:01Z',
                },
              ],
        );
      }),
    );
    renderChat();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Message' }),
      'Why?{Enter}',
    );
    const messages = screen.getByRole('region', { name: 'Messages' });
    await within(messages).findByRole('list', { name: 'Sources' });
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: /Why are leaves green/ }),
      ).toBeInTheDocument(),
    );
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(
      within(messages).getAllByText('Chlorophyll reflects green light.'),
    ).toHaveLength(1);
    expect(historyReads).toBe(1);
  });

  it("shows this visit's exchange after coming back to the conversation", async () => {
    const saved: ChatMessage[] = [];
    serve({
      conversations: [
        conversation,
        { ...conversation, id: 'ch-3', title: 'Roots' },
      ],
    });
    server.use(
      http.get('*/api/chat/conversations/:id/messages', ({ params }) =>
        HttpResponse.json(params['id'] === 'ch-1' ? saved : []),
      ),
      http.post('*/api/chat/conversations/:id/messages', () => {
        saved.push(
          { role: 'USER', text: 'Why?', createdAt: '2026-12-20T10:00:00Z' },
          {
            role: 'ASSISTANT',
            text: 'Because of chlorophyll.',
            createdAt: '2026-12-20T10:00:01Z',
          },
        );
        return sse(token('Because of chlorophyll.'), done);
      }),
    );
    renderChat();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Message' }),
      'Why?{Enter}',
    );
    await screen.findByRole('list', { name: 'Sources' });
    await userEvent.click(screen.getByRole('link', { name: /Roots/ }));
    await screen.findByRole('heading', { name: 'Roots' });
    await userEvent.click(
      screen.getByRole('link', { name: /Why are leaves green\?/ }),
    );

    expect(
      await screen.findByText('Because of chlorophyll.'),
    ).toBeInTheDocument();
  });

  it('lets the user delete a conversation after leaving it mid-reply', async () => {
    serve({
      conversations: [
        conversation,
        { ...conversation, id: 'ch-3', title: 'Roots' },
      ],
      reply: () =>
        new HttpResponse(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(token('Partial')));
            },
          }),
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
    });
    renderChat();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Message' }),
      'Explain{Enter}',
    );
    expect(await screen.findByText('Partial')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: /Roots/ }));
    await userEvent.click(
      screen.getByRole('link', { name: /Why are leaves green\?/ }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Delete Why are leaves green?' }),
      ).toBeEnabled(),
    );
  });

  it('shows history and keeps Shift+Enter as a new line', async () => {
    const api = serve({
      history: [
        {
          role: 'USER',
          text: 'What is a stoma?',
          createdAt: '2026-12-20T10:00:00Z',
        },
        {
          role: 'ASSISTANT',
          text: 'A small **pore**.',
          createdAt: '2026-12-20T10:00:01Z',
        },
      ],
    });
    renderChat();

    expect(await screen.findByText('pore')).toBeInTheDocument();
    await userEvent.type(
      messageBox(),
      'Line one{Shift>}{Enter}{/Shift}Line two',
    );
    expect(messageBox()).toHaveValue('Line one\nLine two');
    expect(api.sent).toEqual([]);
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });

  it('stops a streaming reply', async () => {
    serve({
      reply: () =>
        new HttpResponse(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(token('Partial')));
            },
          }),
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
    });
    renderChat();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Message' }),
      'Explain',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Partial')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete Why are leaves green?' }),
    ).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));

    expect(await screen.findByText('Stopped')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('shows the rate limit wait and retries a failed reply', async () => {
    let calls = 0;
    serve({
      reply: () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'RATE_LIMITED', message: 'Slow down.' },
              { status: 429, headers: { 'Retry-After': '1' } },
            )
          : sse(token('Here you go.'), done);
      },
    });
    renderChat();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Message' }),
      'Hi{Enter}',
    );
    expect(
      await screen.findByText(
        "You're sending messages too quickly. Try again in 1 second.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await within(screen.getByRole('region', { name: 'Messages' })).findByText(
        'Here you go.',
      ),
    ).toBeInTheDocument();
  });

  it('reports a model error and an interrupted stream', async () => {
    let calls = 0;
    serve({
      reply: () => {
        calls += 1;
        return calls === 1
          ? sse(
              `event: error\ndata: ${JSON.stringify({ code: 'INVALID', message: 'The tutor could not answer.' })}\n\n`,
            )
          : sse(token('Half'));
      },
    });
    renderChat();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Message' }),
      'One{Enter}',
    );
    expect(
      await screen.findByText('The tutor could not answer.'),
    ).toBeInTheDocument();
    await userEvent.type(messageBox(), 'Two{Enter}');
    expect(
      await screen.findByText('The reply ended unexpectedly.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
  });

  it('starts a conversation, choosing the course when there are several', async () => {
    const api = serve({
      courses: [course(), course({ id: 'c-2', title: 'Earth Science' })],
    });
    const { router } = renderChat('/chat');

    expect(await screen.findByText('Open a conversation')).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('button', { name: 'New conversation' }),
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Course' }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Earth Science' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/chat/ch-2'),
    );
    expect(api.created).toEqual([{ courseId: 'c-2' }]);
    expect(
      await screen.findByRole('link', { name: /New conversation/ }),
    ).toBeInTheDocument();
  });

  it('starts at once with one course and cancels the course choice', async () => {
    const api = serve();
    const { router } = renderChat('/chat');
    await userEvent.click(
      await screen.findByRole('button', { name: 'New conversation' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/chat/ch-2'),
    );
    expect(api.created).toEqual([{ courseId: 'c-1' }]);
  });

  it('deletes a conversation after confirming', async () => {
    serve();
    const { router } = renderChat();

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Delete Why are leaves green?',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/This deletes “Why are leaves green\?”/),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/chat'));
    expect(await screen.findByText('No conversations yet')).toBeInTheDocument();
  });

  it('keeps a conversation when the delete is cancelled', async () => {
    serve();
    renderChat();
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Delete Why are leaves green?',
      }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen.getByRole('link', { name: /Why are leaves green\?/ }),
    ).toBeInTheDocument();
  });

  it('shows empty and error states', async () => {
    serve({ courses: [], conversations: [] });
    const { unmount } = renderChat('/chat');
    expect(await screen.findByText('No enrolled courses')).toBeInTheDocument();
    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
    unmount();

    serve();
    server.use(
      http.get('*/api/chat/conversations/:id/messages', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
      http.get('*/api/chat/conversations', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
      http.get('*/api/courses', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    renderChat();
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(3));
  });
});
