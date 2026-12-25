import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Question } from '../../api/models';
import {
  course,
  pageOf,
  publishedLesson,
  question,
  writtenQuestion,
} from '../../test/fixtures';
import { renderWithTheme } from '../../test/render';
import { server } from '../../test/server';
import { SessionProviders } from '../../test/session';
import { QuestionDialog } from './QuestionDialog';

function renderNew(courseId = '', topicId = '') {
  const onSaved = vi.fn();
  const onClose = vi.fn();
  server.use(
    http.get('*/api/courses/c-1/lessons', () =>
      HttpResponse.json(pageOf([publishedLesson()])),
    ),
  );
  renderWithTheme(
    <SessionProviders>
      <QuestionDialog
        courses={[course()]}
        courseId={courseId}
        topicId={topicId}
        onClose={onClose}
        onSaved={onSaved}
      />
    </SessionProviders>,
  );
  return {
    onSaved,
    onClose,
    dialog: screen.getByRole('dialog', { name: 'New question' }),
  };
}

function renderEdit(item: Question) {
  const onSaved = vi.fn();
  renderWithTheme(
    <SessionProviders>
      <QuestionDialog question={item} onClose={vi.fn()} onSaved={onSaved} />
    </SessionProviders>,
  );
  return {
    onSaved,
    dialog: screen.getByRole('dialog', { name: 'Edit question' }),
  };
}

const box = (dialog: HTMLElement, name: RegExp) =>
  within(dialog).getByRole('textbox', { name });

describe('QuestionDialog', () => {
  it('explains each missing field of a new multiple-choice question', async () => {
    const { dialog, onSaved } = renderNew();

    expect(dialog).toHaveTextContent('Saved as approved straight away.');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create question' }),
    );

    for (const message of [
      'Choose a course.',
      'Choose a topic.',
      'Enter a question of 10 to 2,000 characters.',
      'Enter four distinct answer options.',
      'Choose the correct answer.',
    ]) {
      expect(await within(dialog).findByText(message)).toBeInTheDocument();
    }
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('creates a multiple-choice question with a source lesson', async () => {
    let body: unknown;
    server.use(
      http.post('*/api/questions', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(question());
      }),
    );
    const { dialog, onSaved } = renderNew();

    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: /Course/ }),
      'Plant Science',
    );
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: /^Topic/ }),
      'Light',
    );
    await userEvent.selectOptions(
      await within(dialog).findByRole('combobox', { name: /Source lesson/ }),
      await within(dialog).findByRole('option', { name: 'Photosynthesis' }),
    );
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: /Difficulty/ }),
      'Hard',
    );
    await userEvent.type(box(dialog, /Question stem/), 'What do plants need?');
    for (const [index, value] of [
      'Light',
      ' Salt ',
      'Sand',
      'Iron',
    ].entries()) {
      await userEvent.type(
        box(dialog, new RegExp(`^Option ${index + 1}$`)),
        value,
      );
    }
    await userEvent.click(
      within(dialog).getByRole('radio', { name: 'Option 1 is correct' }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create question' }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(body).toEqual({
      courseId: 'c-1',
      topicId: 'tp-1',
      lessonId: 'l-1',
      type: 'MCQ',
      difficulty: 4,
      stem: 'What do plants need?',
      options: ['Light', 'Salt', 'Sand', 'Iron'],
      correctOption: 0,
      referenceAnswer: null,
      rubric: null,
    });
  });

  it('clears topic and lesson when the course changes', async () => {
    const { dialog } = renderNew('c-1', 'tp-1');
    const topic = within(dialog).getByRole('combobox', { name: /^Topic/ });
    expect(topic).toHaveValue('tp-1');

    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: /Course/ }),
      '',
    );

    expect(topic).toHaveValue('');
  });

  it('asks for a reference answer and a valid rubric on written questions', async () => {
    const { dialog } = renderNew('c-1', 'tp-1');

    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', { name: /Question type/ }),
      'Writing',
    );
    expect(dialog).toHaveTextContent('Total 1 mark');
    await userEvent.type(
      box(dialog, /Question stem/),
      'Explain how leaves make food.',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Create question' }),
    );

    expect(
      await within(dialog).findByText('Enter a reference answer.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Enter a criterion and a whole number from 1 to 10 for each row.',
      ),
    ).toBeInTheDocument();
  });

  it('edits rubric rows and totals the marks', async () => {
    let body: unknown;
    server.use(
      http.put('*/api/questions/q-2', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(writtenQuestion());
      }),
    );
    const { dialog, onSaved } = renderEdit(writtenQuestion());

    expect(dialog).toHaveTextContent('Total 3 marks');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Add criterion' }),
    );
    await userEvent.type(box(dialog, /^Criterion 3/), 'Uses an example');
    const points = within(dialog).getByRole('spinbutton', {
      name: /Maximum points for criterion 3/,
    });
    await userEvent.clear(points);
    await userEvent.type(points, '4');
    expect(dialog).toHaveTextContent('Total 7 marks');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Remove criterion 1' }),
    );
    expect(dialog).toHaveTextContent('Total 5 marks');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Save question' }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(body).toMatchObject({
      type: 'WRITING',
      options: null,
      correctOption: null,
      rubric: [
        { criterion: 'Names sugar', maxPoints: 1 },
        { criterion: 'Uses an example', maxPoints: 4 },
      ],
    });
  });

  it('explains an empty maximum points field instead of ignoring the save', async () => {
    const save = vi.fn();
    server.use(
      http.put('*/api/questions/q-2', () => {
        save();
        return HttpResponse.json(writtenQuestion());
      }),
    );
    const { dialog } = renderEdit(writtenQuestion());

    await userEvent.clear(
      within(dialog).getByRole('spinbutton', {
        name: /Maximum points for criterion 1/,
      }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Save question' }),
    );

    expect(
      await within(dialog).findByText(
        'Enter a criterion and a whole number from 1 to 10 for each row.',
      ),
    ).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('limits the rubric to six rows and keeps at least one', async () => {
    const { dialog } = renderEdit(
      writtenQuestion({ rubric: [{ criterion: 'Only', maxPoints: 1 }] }),
    );

    expect(
      within(dialog).getByRole('button', { name: 'Remove criterion 1' }),
    ).toBeDisabled();
    const add = within(dialog).getByRole('button', { name: 'Add criterion' });
    for (let row = 0; row < 5; row += 1) {
      await userEvent.click(add);
    }
    expect(add).toBeDisabled();
  });

  it('shows server field errors next to the fields', async () => {
    server.use(
      http.put('*/api/questions/q-1', () =>
        HttpResponse.json(
          {
            code: 'VALIDATION',
            message: 'Invalid',
            fields: { stem: 'This stem already exists.' },
          },
          { status: 400 },
        ),
      ),
    );
    const { dialog } = renderEdit(question());

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Save question' }),
    );

    expect(
      await within(dialog).findByText('This stem already exists.'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('shows other save errors with a working retry', async () => {
    let calls = 0;
    server.use(
      http.put('*/api/questions/q-1', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'X', message: 'Save failed' },
              { status: 500 },
            )
          : HttpResponse.json(question());
      }),
    );
    const { dialog, onSaved } = renderEdit(question({ source: 'MANUAL' }));

    expect(within(dialog).queryByText('AI generated')).toBeNull();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Save question' }),
    );
    expect(await within(dialog).findByText('Save failed')).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Retry' }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('closes from Close and Cancel', async () => {
    const { dialog, onClose } = renderNew();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close' }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
