import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { DraftAnswer, PracticeSession } from '../../api/models';
import {
  attempt,
  choiceItem,
  grade,
  practiceSession,
  writtenItem,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { AUTOSAVE_DELAY } from './use-draft-autosave';
import { WritingBoardPage } from './WritingBoardPage';

function eventStream(...events: string[]) {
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

interface ServeOptions {
  sessions?: PracticeSession[];
  saveDraft?: () => Response;
  events?: () => Response;
}

function serve({
  sessions = [practiceSession()],
  saveDraft = () => HttpResponse.json({ draftSavedAt: '2026-12-20T10:05:00Z' }),
  events = () => eventStream(),
}: ServeOptions = {}) {
  let reads = 0;
  const drafts: DraftAnswer[] = [];
  const submitted: unknown[] = [];
  server.use(
    http.get('*/api/practice-sessions/s-1', () => {
      const next = sessions[Math.min(reads, sessions.length - 1)];
      reads += 1;
      return HttpResponse.json(next);
    }),
    http.put('*/api/attempts/:id/draft', async ({ request }) => {
      drafts.push((await request.json()) as DraftAnswer);
      return saveDraft();
    }),
    http.post('*/api/attempts/a-1/submit', async ({ request }) => {
      submitted.push(await request.json());
      return HttpResponse.json(
        attempt({ status: 'GRADING', answerText: 'Leaves use light.' }),
      );
    }),
    http.post('*/api/attempts/a-2/submit', async ({ request }) => {
      submitted.push(await request.json());
      return HttpResponse.json(
        attempt({
          id: 'a-2',
          status: 'GRADED',
          selectedOption: 0,
          grade: grade({ source: 'AUTO', score: 100 }),
        }),
      );
    }),
    http.get('*/api/practice-sessions/s-1/events', events),
  );
  return { drafts, submitted, reads: () => reads };
}

function renderBoard() {
  return renderRoutes(
    [
      { path: '/practice/:sessionId', element: <WritingBoardPage /> },
      { path: '/practice', element: <h1>Practice list</h1> },
      { path: '/practice/:sessionId/results', element: <h1>Results</h1> },
    ],
    { user: demoUser('STUDENT'), initialEntries: ['/practice/s-1'] },
  );
}

const answerBox = () => screen.getByRole('textbox', { name: 'Your answer' });

const gradingSession = practiceSession({
  items: [
    writtenItem({ status: 'GRADING', answerText: 'Leaves use light.' }),
    choiceItem(),
  ],
});
const gradedSession = practiceSession({
  items: [
    writtenItem({
      status: 'GRADED',
      answerText: 'Leaves use light.',
      grade: grade(),
    }),
    choiceItem(),
  ],
});

describe('WritingBoard', () => {
  afterEach(() => vi.useRealTimers());

  it('shows the question rail, saves a draft after typing and keeps the answer key hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = serve();
    renderBoard();

    const rail = await screen.findByRole('navigation', { name: 'Questions' });
    expect(within(rail).getAllByRole('button')).toHaveLength(2);
    expect(
      within(rail).getByRole('button', { name: /Question 1/ }),
    ).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('0 of 2 answered')).toBeInTheDocument();
    expect(screen.getByText('0 words')).toBeInTheDocument();
    expect(screen.queryByText(/Reference answer/)).toBeNull();

    await userEvent.type(answerBox(), 'Leaves use light');
    expect(screen.getByText('3 words')).toBeInTheDocument();
    expect(screen.getByText('Waiting to save…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(api.drafts).toHaveLength(0);
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY));
    expect(await screen.findByText(/^Saved /)).toBeInTheDocument();
    expect(api.drafts).toHaveLength(1);
    expect(api.drafts.at(-1)).toEqual({
      draftText: 'Leaves use light',
      selectedOption: null,
    });
    expect(within(rail).getByText('Draft')).toBeInTheDocument();
  });

  it('restores a saved draft and moves focus to the question when another is picked', async () => {
    serve({
      sessions: [
        practiceSession({
          items: [
            writtenItem({
              draftText: 'Light and water',
              draftSavedAt: '2026-12-20T10:01:00Z',
            }),
            choiceItem(),
          ],
        }),
      ],
    });
    renderBoard();

    expect(
      await screen.findByDisplayValue('Light and water'),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Saved /)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Question 2/ }));

    const heading = screen.getByRole('heading', { name: /Question 2/ });
    expect(heading).toHaveFocus();
    expect(
      screen.getByText('AI generated, not yet reviewed'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'Choose one option' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByDisplayValue('Light and water')).toBeInTheDocument();
  });

  it('keeps the answer when a save fails, warns before leaving and saves on retry', async () => {
    let accept = false;
    const api = serve({
      saveDraft: () =>
        accept
          ? HttpResponse.json({ draftSavedAt: '2026-12-20T10:05:00Z' })
          : HttpResponse.error(),
    });
    const { router } = renderBoard();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Your answer' }),
      'Stomata',
    );
    expect(
      await screen.findByText('Not saved.', {}, { timeout: 3_000 }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Questions' })).getByText(
        'Not saved',
      ),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('link', { name: 'Back to practice' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(
        'Your answer has unsaved changes. Leave anyway?',
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Stay' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/practice/s-1');
    expect(answerBox()).toHaveValue('Stomata');

    accept = true;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/^Saved /)).toBeInTheDocument();
    expect(api.drafts.at(-1)?.draftText).toBe('Stomata');

    await userEvent.click(
      screen.getByRole('link', { name: 'Back to practice' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Practice list' }),
    ).toBeInTheDocument();
  });

  it('saves pending work before leaving without asking', async () => {
    serve();
    renderBoard();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Your answer' }),
      'Light',
    );
    await userEvent.click(
      screen.getByRole('link', { name: 'Back to practice' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Practice list' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('submits a written answer and shows the grade when the stream reports it', async () => {
    const api = serve({
      sessions: [practiceSession(), gradedSession],
      events: () =>
        eventStream(
          'event: grade\ndata: {"attemptId":"a-1","status":"GRADED","score":75}\n\n',
        ),
    });
    renderBoard();

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Your answer' }),
      'Leaves use light.',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Submit answer' }),
    );

    const details = await screen.findByRole('region', { name: 'Grade' });
    expect(within(details).getByText('AI graded')).toBeInTheDocument();
    expect(within(details).getByText('75%')).toBeInTheDocument();
    expect(
      within(details).getByRole('table', { name: 'Rubric scores' }),
    ).toBeInTheDocument();
    expect(
      within(details).getByText('Thinks roots make sugar'),
    ).toBeInTheDocument();
    expect(screen.getByText('Leaves use light.')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 answered')).toBeInTheDocument();
    expect(api.submitted).toEqual([
      { answerText: 'Leaves use light.', selectedOption: null },
    ]);
  });

  it('polls for the grade when the stream is unavailable', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve({
      sessions: [gradingSession, gradingSession, gradedSession],
      events: () => HttpResponse.error(),
    });
    renderBoard();

    expect(await screen.findByText('Grading…')).toBeInTheDocument();
    expect(screen.getAllByText('Submitted')).toHaveLength(2);
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.getByText('Grading…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(await screen.findByText('AI graded')).toBeInTheDocument();
  });

  it('marks a multiple choice answer right away', async () => {
    const api = serve({
      sessions: [
        practiceSession(),
        practiceSession({
          items: [
            writtenItem(),
            {
              ...choiceItem({
                status: 'GRADED',
                selectedOption: 0,
                grade: grade({
                  source: 'AUTO',
                  score: 100,
                  perCriterion: null,
                  misconceptions: null,
                  feedback: null,
                }),
              }),
              question: { ...choiceItem().question, correctOption: 0 },
            },
          ],
        }),
      ],
    });
    renderBoard();

    await userEvent.click(
      await screen.findByRole('button', { name: /Question 2/ }),
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Light' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Submit answer' }),
    );

    const result = await screen.findByTestId('choice-result');
    expect(within(result).getByText('Correct')).toBeInTheDocument();
    expect(
      await screen.findByText('Correct option: Light'),
    ).toBeInTheDocument();
    expect(
      within(result).getByText('Selected option: Light'),
    ).toBeInTheDocument();
    expect(api.submitted).toEqual([{ answerText: null, selectedOption: 0 }]);
  });

  it('works with the keyboard alone', async () => {
    const api = serve({
      sessions: [
        practiceSession(),
        practiceSession({
          items: [
            writtenItem(),
            choiceItem({
              status: 'GRADED',
              selectedOption: 0,
              grade: grade({ source: 'AUTO', score: 100 }),
            }),
          ],
        }),
      ],
    });
    renderBoard();
    const tabTo = async (target: HTMLElement) => {
      for (
        let step = 0;
        step < 30 && document.activeElement !== target;
        step += 1
      ) {
        await userEvent.tab();
      }
      expect(target).toHaveFocus();
    };

    await tabTo(await screen.findByRole('button', { name: /Question 2/ }));
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: /Question 2/ })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Light' })).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    await tabTo(screen.getByRole('button', { name: 'Submit answer' }));
    await userEvent.keyboard('{Enter}');

    expect(await screen.findByTestId('choice-result')).toBeInTheDocument();
    expect(api.submitted).toEqual([{ answerText: null, selectedOption: 0 }]);
  });

  it('submits every draft at once', async () => {
    const submitted: string[] = [];
    serve();
    server.use(
      http.post('*/api/practice-sessions/s-1/submit', () => {
        submitted.push('all');
        return HttpResponse.json(gradingSession);
      }),
    );
    renderBoard();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Submit all' }),
    );

    expect(await screen.findByText('Grading…')).toBeInTheDocument();
    expect(submitted).toEqual(['all']);
    expect(
      screen.getByRole('link', { name: 'View results' }),
    ).toBeInTheDocument();
  });

  it('reloads the session and shows the error when a submit conflicts', async () => {
    const api = serve({ sessions: [practiceSession(), gradingSession] });
    server.use(
      http.post('*/api/attempts/a-1/submit', () =>
        HttpResponse.json(
          { code: 'CONFLICT', message: 'Already submitted.' },
          { status: 409 },
        ),
      ),
    );
    renderBoard();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Submit answer' }),
    );

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(await screen.findByText('Grading…')).toBeInTheDocument();
    expect(api.reads()).toBeGreaterThan(1);
  });

  it('shows an empty state for a session without questions and an error with retry', async () => {
    serve({ sessions: [practiceSession({ items: [] })] });
    const { unmount } = renderBoard();
    expect(
      await screen.findByText('No questions in this session'),
    ).toBeInTheDocument();
    unmount();

    server.use(
      http.get('*/api/practice-sessions/s-1', () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Not found.' },
          { status: 404 },
        ),
      ),
    );
    renderBoard();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
