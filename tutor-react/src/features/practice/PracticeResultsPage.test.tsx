import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { PracticeSession, Role } from '../../api/models';
import {
  choiceItem,
  grade,
  practiceSession,
  writtenItem,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { PracticeResultsPage } from './PracticeResultsPage';

const staffWritten = {
  ...writtenItem({
    status: 'GRADED',
    answerText: 'Leaves use light.',
    grade: grade(),
  }),
  question: {
    ...writtenItem().question,
    referenceAnswer: 'Leaves turn **light** into sugar.',
    rubric: [{ criterion: 'Names light', maxPoints: 2 }],
  },
};

const graded = practiceSession({
  status: 'GRADED',
  averageScore: 80,
  items: [
    staffWritten,
    {
      ...choiceItem({
        status: 'GRADED',
        selectedOption: 1,
        grade: grade({
          source: 'AUTO',
          score: 0,
          feedback: null,
          perCriterion: null,
          misconceptions: null,
        }),
      }),
      question: { ...choiceItem().question, correctOption: 0 },
    },
  ],
});

function serve(sessions: PracticeSession[]) {
  let reads = 0;
  server.use(
    http.get('*/api/practice-sessions/s-1', () => {
      const next = sessions[Math.min(reads, sessions.length - 1)];
      reads += 1;
      return HttpResponse.json(next);
    }),
  );
}

function renderResults(role: Role) {
  return renderRoutes(
    [
      {
        path: '/practice/:sessionId/results',
        element: <PracticeResultsPage />,
      },
    ],
    { user: demoUser(role), initialEntries: ['/practice/s-1/results'] },
  );
}

describe('PracticeResultsPage', () => {
  it('shows the student the score summary, their answers and feedback without the answer key', async () => {
    serve([
      {
        ...graded,
        items: graded.items.map(({ question, ...item }) => {
          const { referenceAnswer, rubric, ...studentQuestion } = question;
          void referenceAnswer;
          void rubric;
          return { ...item, question: studentQuestion };
        }),
      },
    ]);
    renderResults('STUDENT');

    expect(
      await screen.findByRole('img', { name: 'Average score 80%' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 graded')).toBeInTheDocument();
    const written = screen.getByRole('article', { name: 'Question 1' });
    expect(within(written).getByText('Your answer')).toBeInTheDocument();
    expect(within(written).getByText('AI graded')).toBeInTheDocument();
    expect(
      within(written).getByRole('heading', { name: 'Feedback' }),
    ).toBeInTheDocument();
    const choice = screen.getByRole('article', { name: 'Question 2' });
    expect(within(choice).getByText('Incorrect')).toBeInTheDocument();
    expect(screen.queryByText('Reference answer')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Override grade' })).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Back to practice' }),
    ).toBeInTheDocument();
  });

  it('offers to continue a session that is still in progress', async () => {
    serve([practiceSession()]);
    renderResults('STUDENT');

    expect(
      await screen.findByRole('link', { name: 'Continue practice' }),
    ).toHaveAttribute('href', '/practice/s-1');
    expect(screen.getAllByText('Awaiting submission')).toHaveLength(2);
    expect(screen.queryByRole('region', { name: 'Score summary' })).toBeNull();
  });

  it('lets a tutor override a grade and shows the new score', async () => {
    let override: unknown;
    serve([
      graded,
      {
        ...graded,
        items: [
          {
            ...staffWritten,
            attempt: {
              ...staffWritten.attempt,
              grade: grade({
                source: 'HUMAN',
                score: 84,
                graderName: 'Uma Tutor',
              }),
            },
          },
          ...graded.items.slice(1),
        ],
      },
    ]);
    server.use(
      http.post('*/api/attempts/a-1/grade-override', async ({ request }) => {
        override = await request.json();
        return HttpResponse.json(grade({ source: 'HUMAN', score: 84 }));
      }),
    );
    renderResults('TUTOR');

    const written = await screen.findByRole('article', { name: 'Question 1' });
    expect(within(written).getByText('Reference answer')).toBeInTheDocument();
    expect(
      within(written).getByText('Names light (2 points)'),
    ).toBeInTheDocument();
    expect(within(written).getByText('Student answer')).toBeInTheDocument();
    await userEvent.click(
      within(written).getByRole('button', { name: 'Override grade' }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Override grade',
    });
    expect(within(dialog).getByText(/Model score 75\./)).toBeInTheDocument();
    const save = within(dialog).getByRole('button', { name: 'Save grade' });
    expect(save).toBeDisabled();
    const score = within(dialog).getByRole('spinbutton', { name: 'Score' });
    await userEvent.clear(score);
    await userEvent.type(score, '84');
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /Feedback/ }),
      '  Clear link to diffusion.  ',
    );
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(override).toEqual({
      score: 84,
      feedback: 'Clear link to diffusion.',
    });
    expect(
      await within(
        screen.getByRole('article', { name: 'Question 1' }),
      ).findByText('Graded by Uma Tutor'),
    ).toBeInTheDocument();
  });

  it('loads the machine grade behind a human override for the dialog', async () => {
    const human = grade({
      id: 'g-2',
      source: 'HUMAN',
      score: 90,
      graderName: 'Uma Tutor',
      gradedAt: '2026-12-21T10:00:00Z',
    });
    serve([
      {
        ...graded,
        items: [
          {
            ...staffWritten,
            attempt: { ...staffWritten.attempt, grade: human },
          },
        ],
      },
    ]);
    server.use(
      http.get('*/api/attempts/a-1', () =>
        HttpResponse.json({
          ...staffWritten.attempt,
          grade: human,
          grades: [
            human,
            grade({ id: 'g-0', score: 40, gradedAt: '2026-12-19T10:00:00Z' }),
            grade({ id: 'g-1', score: 60 }),
          ],
        }),
      ),
    );
    renderResults('TEACHER');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Override grade' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/Model score 60\./),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('spinbutton', { name: 'Score' }),
    ).toHaveValue(90);
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('retries failed grading for staff and polls while answers are grading', async () => {
    const regraded: string[] = [];
    const failed = practiceSession({
      status: 'SUBMITTED',
      items: [writtenItem({ status: 'GRADING_FAILED', answerText: 'Leaves.' })],
    });
    serve([
      failed,
      practiceSession({
        status: 'SUBMITTED',
        averageScore: 50,
        items: [
          writtenItem({ status: 'GRADING', answerText: 'Leaves.' }),
          choiceItem({
            status: 'GRADED',
            grade: grade({ source: 'AUTO', score: 100 }),
          }),
        ],
      }),
    ]);
    server.use(
      http.post('*/api/attempts/a-1/regrade', () => {
        regraded.push('a-1');
        return HttpResponse.json(writtenItem({ status: 'GRADING' }).attempt);
      }),
    );
    renderResults('TEACHER');

    expect(await screen.findByText('Grading failed')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Retry grading' }),
    );

    expect(await screen.findByText('1 grading…')).toBeInTheDocument();
    expect(regraded).toEqual(['a-1']);
  });

  it('shows the error state with retry and an empty state', async () => {
    server.use(
      http.get('*/api/practice-sessions/s-1', () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Not found.' },
          { status: 404 },
        ),
      ),
    );
    const { unmount } = renderResults('PARENT');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    unmount();

    serve([practiceSession({ items: [] })]);
    renderResults('PARENT');
    expect(
      await screen.findByText('There are no answers to review.'),
    ).toBeInTheDocument();
  });
});
