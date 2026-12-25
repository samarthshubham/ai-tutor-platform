import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Link } from 'react-router';
import type { Course, Lesson, LessonFields } from '../../api/models';
import { course, publishedLesson, staffLesson } from '../../test/fixtures';
import { server } from '../../test/server';
import { renderRoutes } from '../../test/session';
import { LessonEditorPage } from './LessonEditorPage';

function serve({
  lesson = staffLesson(),
  courseData = course(),
}: { lesson?: Lesson; courseData?: Course } = {}) {
  server.use(
    http.get('*/api/lessons/l-1', () => HttpResponse.json(lesson)),
    http.get('*/api/courses/c-1', () => HttpResponse.json(courseData)),
  );
}

function renderEditor(path: string) {
  return renderRoutes(
    [
      {
        path: '/courses/:courseId/lessons/new',
        element: (
          <>
            <LessonEditorPage />
            <Link to="/elsewhere">Elsewhere</Link>
          </>
        ),
      },
      {
        path: '/lessons/:lessonId/edit',
        element: (
          <>
            <LessonEditorPage />
            <Link to="/elsewhere">Elsewhere</Link>
          </>
        ),
      },
      { path: '/lessons/:lessonId', element: <h1>Lesson page</h1> },
      { path: '/courses/:courseId', element: <h1>Course page</h1> },
      { path: '/elsewhere', element: <h1>Elsewhere page</h1> },
    ],
    { initialEntries: [path] },
  );
}

const markdownBox = () =>
  screen.getByRole('textbox', { name: /Lesson Markdown/ });
const titleBox = () => screen.getByRole('textbox', { name: /Lesson title/ });

describe('LessonEditorPage', () => {
  it('creates a lesson with a live preview and opens its edit page', async () => {
    serve();
    let created: LessonFields | undefined;
    server.use(
      http.post('*/api/courses/c-1/lessons', async ({ request }) => {
        created = (await request.json()) as LessonFields;
        return HttpResponse.json(staffLesson({ ...created, id: 'l-1' }));
      }),
    );
    const { router } = renderEditor('/courses/c-1/lessons/new');

    await screen.findByRole('textbox', { name: /Lesson title/ });
    expect(
      screen.getByRole('heading', { level: 1, name: 'New lesson' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to Plant Science' }),
    ).toHaveAttribute('href', '/courses/c-1');
    const save = screen.getByRole('button', { name: 'Save draft' });
    expect(save).toBeDisabled();

    await userEvent.click(titleBox());
    await userEvent.paste('Photosynthesis');
    await userEvent.click(screen.getByRole('combobox', { name: /Topic/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Light' }));
    await userEvent.click(markdownBox());
    await userEvent.paste('## Plants use light');

    expect(screen.getByText('3 words')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Preview' })).getByRole(
        'heading',
        {
          name: 'Plants use light',
        },
      ),
    ).toBeInTheDocument();

    await userEvent.click(save);

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/lessons/l-1/edit'),
    );
    expect(created).toEqual({
      title: 'Photosynthesis',
      topicId: 'tp-1',
      bodyMarkdown: '## Plants use light',
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit lesson' }),
    ).toBeInTheDocument();
    expect(titleBox()).toHaveValue('Photosynthesis');
  });

  it('saves a draft, then submits it for review', async () => {
    serve({ lesson: staffLesson({ reviewComment: 'Add an example.' }) });
    let updated: unknown;
    server.use(
      http.put('*/api/lessons/l-1', async ({ request }) => {
        updated = await request.json();
        return HttpResponse.json(
          staffLesson({ bodyMarkdown: '## Plants make sugar' }),
        );
      }),
      http.post('*/api/lessons/l-1/submit', () =>
        HttpResponse.json(staffLesson({ status: 'IN_REVIEW' })),
      ),
    );
    const { router } = renderEditor('/lessons/l-1/edit');

    expect(
      await screen.findByRole('region', { name: 'Reviewer comment' }),
    ).toHaveTextContent('Add an example.');
    expect(markdownBox()).toHaveValue('## Plants use light');
    const submit = screen.getByRole('button', { name: 'Submit for review' });
    expect(submit).toBeEnabled();

    await userEvent.clear(markdownBox());
    await userEvent.paste('## Plants make sugar');

    expect(submit).toBeDisabled();
    expect(
      screen.getByText('Save changes before submitting.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Draft saved');
    expect(updated).toEqual({
      title: 'Photosynthesis',
      topicId: 'tp-1',
      bodyMarkdown: '## Plants make sugar',
    });
    expect(submit).toBeEnabled();
    await userEvent.click(submit);

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/lessons/l-1'),
    );
  });

  it('asks before leaving with unsaved changes', async () => {
    serve();
    renderEditor('/lessons/l-1/edit');
    await userEvent.type(
      await screen.findByRole('textbox', { name: /Lesson title/ }),
      ' 2',
    );

    await userEvent.click(screen.getByRole('link', { name: 'Elsewhere' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved changes?',
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Keep editing' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(titleBox()).toHaveValue('Photosynthesis 2');
    await userEvent.click(screen.getByRole('link', { name: 'Elsewhere' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Discard',
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Elsewhere page' }),
    ).toBeInTheDocument();
  });

  it('shows a save error with a working retry', async () => {
    serve();
    let calls = 0;
    server.use(
      http.put('*/api/lessons/l-1', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'X', message: 'Save failed' },
              { status: 500 },
            )
          : HttpResponse.json(staffLesson());
      }),
    );
    renderEditor('/lessons/l-1/edit');
    await userEvent.type(
      await screen.findByRole('textbox', { name: /Lesson title/ }),
      '!',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Draft saved');
  });

  it('refuses to edit a lesson that is not a draft', async () => {
    serve({ lesson: staffLesson({ status: 'IN_REVIEW' }) });
    renderEditor('/lessons/l-1/edit');

    expect(
      await screen.findByRole('heading', {
        name: 'This lesson cannot be edited',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to lesson' }),
    ).toHaveAttribute('href', '/lessons/l-1');
  });

  it('refuses to edit a published copy', async () => {
    serve({ lesson: publishedLesson() });
    renderEditor('/lessons/l-1/edit');

    expect(
      await screen.findByRole('heading', {
        name: 'This lesson cannot be edited',
      }),
    ).toBeInTheDocument();
  });

  it('asks for a topic first when the course has none', async () => {
    serve({ courseData: course({ topics: [] }) });
    renderEditor('/courses/c-1/lessons/new');

    expect(
      await screen.findByRole('heading', { name: 'No topics' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to Plant Science' }),
    ).toBeInTheDocument();
  });

  it('shows a loading error with a working retry', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/courses/c-1', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'X', message: 'Course failed' },
              { status: 500 },
            )
          : HttpResponse.json(course());
      }),
    );
    renderEditor('/courses/c-1/lessons/new');

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading lesson editor…',
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Course failed');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('textbox', { name: /Lesson title/ }),
    ).toBeInTheDocument();
  });
});
