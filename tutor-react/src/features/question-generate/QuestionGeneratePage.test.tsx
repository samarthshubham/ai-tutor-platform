import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type {
  Course,
  LessonIndexStatus,
  QuestionGenerationJob,
} from '../../api/models';
import {
  course,
  generationJob,
  indexStatus,
  pageOf,
  question,
  staffLesson,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { renderRoutes } from '../../test/session';
import { QuestionGeneratePage } from './QuestionGeneratePage';

const published = staffLesson({
  status: 'PUBLISHED',
  publishedVersion: 1,
  topicId: 'tp-2',
});

function serve({
  courses = [course()],
  index = indexStatus(),
  jobs = [generationJob({ status: 'DONE', createdCount: 2 })],
}: {
  courses?: Course[];
  index?: LessonIndexStatus;
  jobs?: QuestionGenerationJob[];
} = {}) {
  let jobCall = 0;
  let started: unknown;
  server.use(
    http.get('*/api/courses', () => HttpResponse.json(pageOf(courses))),
    http.get('*/api/courses/c-1/lessons', () =>
      HttpResponse.json(
        pageOf([published, staffLesson({ id: 'l-2', title: 'Draft only' })]),
      ),
    ),
    http.get('*/api/lessons/l-1/index-status', () => HttpResponse.json(index)),
    http.post('*/api/question-generation-jobs', async ({ request }) => {
      started = await request.json();
      return HttpResponse.json(generationJob());
    }),
    http.get('*/api/question-generation-jobs/j-1', () => {
      const next = jobs[Math.min(jobCall, jobs.length - 1)];
      jobCall += 1;
      return HttpResponse.json(next);
    }),
    http.get('*/api/questions', () =>
      HttpResponse.json(
        pageOf([
          question(),
          question({ id: 'q-3', stem: 'Which part holds chlorophyll?' }),
        ]),
      ),
    ),
  );
  return { started: () => started, jobCalls: () => jobCall };
}

function renderPage() {
  return renderRoutes(
    [
      { path: '/questions/generate', element: <QuestionGeneratePage /> },
      { path: '/questions', element: <h1>Bank page</h1> },
    ],
    { initialEntries: ['/questions/generate'] },
  );
}

async function chooseLesson() {
  await userEvent.selectOptions(
    await screen.findByRole('combobox', { name: /Course/ }),
    'Plant Science',
  );
  const lesson = screen.getByRole('combobox', { name: /Published lesson/ });
  await userEvent.selectOptions(
    lesson,
    await screen.findByRole('option', { name: 'Photosynthesis' }),
  );
}

async function advance(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

describe('QuestionGeneratePage', () => {
  afterEach(() => vi.useRealTimers());

  it('generates questions, polls the job and shows the results for review', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = serve({
      jobs: [
        generationJob({ status: 'RUNNING', createdCount: 1 }),
        generationJob({
          status: 'DONE',
          createdCount: 2,
          skippedDuplicates: 1,
        }),
      ],
    });
    renderPage();

    expect(
      await screen.findByText('Nothing generated yet'),
    ).toBeInTheDocument();
    await chooseLesson();
    expect(screen.queryByRole('option', { name: 'Draft only' })).toBeNull();
    expect(screen.getByRole('combobox', { name: /^Topic/ })).toHaveValue(
      'tp-2',
    );
    const number = screen.getByRole('spinbutton', { name: /Number/ });
    await userEvent.clear(number);
    await userEvent.type(number, '2');
    const start = screen.getByRole('button', { name: 'Start' });
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);

    const progress = await screen.findByRole('region', {
      name: 'Generation progress',
    });
    expect(within(progress).getByText('Generation queued')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generating…' })).toBeDisabled();
    expect(api.started()).toEqual({
      lessonId: 'l-1',
      topicId: 'tp-2',
      type: 'MCQ',
      difficulty: 3,
      count: 2,
    });

    await advance(2_000);
    expect(
      await within(progress).findByText('1 of 2 written'),
    ).toBeInTheDocument();
    expect(
      within(progress).getByRole('progressbar', { name: 'Questions written' }),
    ).toHaveAttribute('aria-valuenow', '1');
    await advance(2_000);
    const results = await screen.findByRole('region', {
      name: 'Generated questions',
    });
    expect(results).toHaveTextContent(
      'Generation complete. 1 duplicate skipped.',
    );
    expect(await within(results).findAllByTestId('question-card')).toHaveLength(
      2,
    );

    await advance(10_000);
    expect(api.jobCalls()).toBe(2);
  });

  it('asks to wait for indexing before starting', async () => {
    let indexCalls = 0;
    serve();
    server.use(
      http.get('*/api/lessons/l-1/index-status', () => {
        indexCalls += 1;
        return HttpResponse.json(indexStatus({ status: 'INDEXING' }));
      }),
    );
    renderPage();

    await chooseLesson();
    expect(
      await screen.findByText(
        'The selected lesson must finish indexing before you can generate questions.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    await userEvent.click(
      screen.getByRole('button', { name: 'Check index status' }),
    );
    await waitFor(() => expect(indexCalls).toBe(2));
  });

  it('shows a failed job with Try again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = serve({
      jobs: [generationJob({ status: 'FAILED', error: 'Model offline' })],
    });
    renderPage();

    await chooseLesson();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    await advance(2_000);

    expect(await screen.findByText('Model offline')).toBeInTheDocument();
    expect(screen.getByText('Generation failed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(api.started()).toBeTruthy());
  });

  it('stops polling after three minutes and offers a manual check', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = serve({ jobs: [generationJob({ status: 'RUNNING' })] });
    renderPage();

    await chooseLesson();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    await advance(181_000);

    expect(
      await screen.findByText(/Generation is still in progress/),
    ).toBeInTheDocument();
    const calls = api.jobCalls();
    await advance(10_000);
    expect(api.jobCalls()).toBe(calls);
    await userEvent.click(
      screen.getByRole('button', { name: 'Check job status' }),
    );
    await waitFor(() => expect(api.jobCalls()).toBe(calls + 1));
  });

  it('shows a done job without new questions', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve({ jobs: [generationJob({ status: 'DONE', createdCount: 0 })] });
    renderPage();

    await chooseLesson();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    await advance(2_000);

    expect(await screen.findByText('No new questions')).toBeInTheDocument();
  });

  it('shows a start error and the empty course state', async () => {
    serve();
    server.use(
      http.post('*/api/question-generation-jobs', () =>
        HttpResponse.json(
          { code: 'X', message: 'Too many jobs' },
          { status: 429 },
        ),
      ),
    );
    renderPage();

    await chooseLesson();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('Too many jobs')).toBeInTheDocument();
  });

  it('explains when no course is available', async () => {
    serve({ courses: [course({ status: 'ARCHIVED' })] });
    renderPage();

    expect(await screen.findByText('No courses available')).toBeInTheDocument();
  });

  it('rejects a count outside 1 to 10', async () => {
    serve();
    renderPage();

    const number = await screen.findByRole('spinbutton', { name: /Number/ });
    await userEvent.clear(number);
    await userEvent.type(number, '11');

    expect(
      await screen.findByText('Enter a whole number from 1 to 10.'),
    ).toBeInTheDocument();
  });
});
