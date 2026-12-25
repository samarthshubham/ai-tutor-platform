import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Course, Question, Role } from '../../api/models';
import { course, pageOf, question, writtenQuestion } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { QuestionBankPage } from './QuestionBankPage';

interface BankOptions {
  courses?: Course[];
  questions?: Question[];
  totalPages?: number;
  failFirst?: boolean;
}

function serveBank({
  courses = [course(), course({ id: 'c-2', title: 'Old', status: 'ARCHIVED' })],
  questions = [question(), writtenQuestion({ courseId: 'c-2' })],
  totalPages = 1,
  failFirst = false,
}: BankOptions = {}) {
  const lists: Record<string, string>[] = [];
  let failed = !failFirst;
  server.use(
    http.get('*/api/courses', () => HttpResponse.json(pageOf(courses))),
    http.get('*/api/questions', ({ request }) => {
      const query = Object.fromEntries(new URL(request.url).searchParams);
      if (query['size'] === '1') {
        const counts: Record<string, number> = {
          DRAFT: 4,
          APPROVED: 3,
          REJECTED: 1,
          RETIRED: 0,
        };
        return HttpResponse.json(
          pageOf([], { totalElements: counts[query['status'] ?? ''] ?? 0 }),
        );
      }
      lists.push(query);
      if (!failed) {
        failed = true;
        return HttpResponse.json(
          { code: 'X', message: 'Bank failed' },
          { status: 500 },
        );
      }
      const page = Number(query['page'] ?? 0);
      return HttpResponse.json(pageOf(questions, { page, totalPages }));
    }),
  );
  return lists;
}

function renderBank(role: Role = 'TEACHER', path = '/questions') {
  return renderRoutes(
    [
      { path: '/questions', element: <QuestionBankPage /> },
      { path: '/questions/generate', element: <h1>Generate page</h1> },
    ],
    { user: demoUser(role), initialEntries: [path] },
  );
}

describe('QuestionBankPage', () => {
  it('shows status counts and editable cards for a teacher', async () => {
    serveBank();
    renderBank();

    expect(
      screen.getByRole('heading', { name: 'Question bank' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Generate questions' }),
    ).toHaveAttribute('href', '/questions/generate');
    const pills = screen.getByRole('group', { name: 'Status' });
    expect(
      await within(pills).findByRole('button', { name: 'Needs review · 4' }),
    ).toBeInTheDocument();
    expect(within(pills).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const cards = await screen.findAllByTestId('question-card');
    expect(
      within(cards[0] as HTMLElement).getByRole('button', { name: 'Approve' }),
    ).toBeInTheDocument();
    expect(within(cards[1] as HTMLElement).queryByRole('button')).toBeNull();
  });

  it('keeps filters in the URL and resets the topic with the course', async () => {
    const lists = serveBank();
    const { router } = renderBank('TEACHER', '/questions?page=1');
    await screen.findAllByTestId('question-card');

    await userEvent.click(screen.getByRole('button', { name: /^Approved/ }));
    expect(router.state.location.search).toBe('?status=APPROVED');
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Course' }),
      'Plant Science',
    );
    const topic = screen.getByRole('combobox', { name: 'Topic' });
    expect(topic).toBeEnabled();
    await userEvent.selectOptions(topic, 'Light');
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Type' }),
      'Writing',
    );
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Source' }),
      'Manual',
    );
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Course' }),
      '',
    );

    await waitFor(() =>
      expect(router.state.location.search).toBe(
        '?status=APPROVED&type=WRITING&source=MANUAL',
      ),
    );
    expect(lists.at(-1)).toMatchObject({
      status: 'APPROVED',
      type: 'WRITING',
      source: 'MANUAL',
    });
    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(router.state.location.search).toBe('?type=WRITING&source=MANUAL');
  });

  it('moves back to the last page when the page is past the end', async () => {
    serveBank({ totalPages: 2 });
    const { router } = renderBank('TEACHER', '/questions?page=5');

    await waitFor(() => expect(router.state.location.search).toBe('?page=1'));
  });

  it('shows the empty state and a loading error with retry', async () => {
    serveBank({ questions: [], failFirst: true });
    renderBank();

    expect(await screen.findByText('Bank failed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No questions found')).toBeInTheDocument();
  });

  it('shows a course filter error with retry', async () => {
    serveBank();
    let calls = 0;
    server.use(
      http.get('*/api/courses', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'X', message: 'Courses failed' },
              { status: 500 },
            )
          : HttpResponse.json(pageOf([course()]));
      }),
    );
    renderBank();

    expect(await screen.findByText('Courses failed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('option', { name: 'Plant Science' }),
    ).toBeInTheDocument();
  });

  it('lets a tutor read questions without review controls', async () => {
    serveBank();
    renderBank('TUTOR');

    expect(await screen.findAllByTestId('question-card')).toHaveLength(2);
    expect(
      screen.getByText('Questions teachers have written or reviewed.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Generate questions' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: /^(New question|Approve|Reject|Edit|Retire)$/,
      }),
    ).toBeNull();
  });

  it('creates a question with the current course and topic filters', async () => {
    serveBank();
    server.use(
      http.get('*/api/courses/c-1/lessons', () =>
        HttpResponse.json(pageOf([])),
      ),
      http.post('*/api/questions', () =>
        HttpResponse.json(question({ id: 'q-9' })),
      ),
    );
    renderBank('TEACHER', '/questions?courseId=c-1&topicId=tp-2');

    await userEvent.click(
      await screen.findByRole('button', { name: 'New question' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'New question' });
    expect(
      within(dialog).getByRole('combobox', { name: /Course/ }),
    ).toHaveValue('c-1');
    expect(
      within(dialog).getByRole('combobox', { name: /^Topic/ }),
    ).toHaveValue('tp-2');
    expect(within(dialog).queryByRole('option', { name: 'Old' })).toBeNull();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
