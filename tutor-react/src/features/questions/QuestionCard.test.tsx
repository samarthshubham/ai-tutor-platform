import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Question } from '../../api/models';
import { recordRequests } from '../../test/api';
import { question, writtenQuestion } from '../../test/fixtures';
import { renderWithTheme } from '../../test/render';
import { server } from '../../test/server';
import { SessionProviders } from '../../test/session';
import { MemoryRouter } from 'react-router';
import { QuestionCard } from './QuestionCard';

function renderCard(item: Question = question(), editable = true) {
  renderWithTheme(
    <SessionProviders>
      <MemoryRouter>
        <QuestionCard question={item} editable={editable} />
      </MemoryRouter>
    </SessionProviders>,
  );
  return screen.getByTestId('question-card');
}

describe('QuestionCard', () => {
  it('shows a multiple-choice question with its correct option', () => {
    const card = renderCard();

    expect(card).toHaveAccessibleName('What do plants need to make sugar?');
    for (const chip of ['Draft', 'AI generated', 'Multiple choice', 'Medium']) {
      expect(within(card).getByText(chip)).toBeInTheDocument();
    }
    expect(
      within(card).getByRole('link', { name: 'Source lesson' }),
    ).toHaveAttribute('href', '/lessons/l-1');
    const options = within(card).getAllByRole('listitem');
    expect(options).toHaveLength(4);
    expect(options[0]).toHaveTextContent('Light');
    expect(options[0]).toHaveTextContent('Correct');
    expect(card).toHaveAttribute('aria-keyshortcuts', 'A R');
  });

  it('shows a written question with its reference answer, rubric and marks', () => {
    const card = renderCard(
      writtenQuestion({
        status: 'REJECTED',
        rejectReason: 'Too vague.',
        lessonId: null,
      }),
      false,
    );

    expect(within(card).getByText('Writing · 3 marks')).toBeInTheDocument();
    expect(within(card).getByText(/Leaves use light/)).toBeInTheDocument();
    const table = within(card).getByRole('table', { name: 'Rubric' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(card).toHaveTextContent('Rejection reason Too vague.');
    expect(within(card).queryByRole('button')).toBeNull();
    expect(card).not.toHaveAttribute('tabindex');
  });

  it('approves a draft', async () => {
    const card = renderCard();
    const requests = recordRequests(() =>
      HttpResponse.json(question({ status: 'APPROVED' })),
    );

    await userEvent.click(
      within(card).getByRole('button', { name: 'Approve' }),
    );

    expect(requests[0]).toMatchObject({
      method: 'POST',
      path: '/api/questions/q-1/approve',
    });
  });

  it('rejects a draft with a reason and can cancel', async () => {
    const card = renderCard();
    const requests = recordRequests(() =>
      HttpResponse.json(question({ status: 'REJECTED' })),
    );

    await userEvent.click(within(card).getByRole('button', { name: 'Reject' }));
    const reason = within(card).getByRole('textbox', {
      name: /Rejection reason/,
    });
    expect(reason).toHaveFocus();
    await userEvent.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(within(card).queryByRole('textbox')).toBeNull();

    await userEvent.click(within(card).getByRole('button', { name: 'Reject' }));
    const submit = within(card).getByRole('button', {
      name: 'Reject question',
    });
    expect(submit).toBeDisabled();
    await userEvent.type(within(card).getByRole('textbox'), '  Too easy.  ');
    await userEvent.click(submit);

    expect(requests[0]).toMatchObject({
      path: '/api/questions/q-1/reject',
      body: { reason: 'Too easy.' },
    });
  });

  it('approves with A and opens the reject form with R on the focused card', async () => {
    const card = renderCard();
    const requests = recordRequests(() =>
      HttpResponse.json(question({ status: 'APPROVED' })),
    );

    card.focus();
    fireEvent.keyDown(card, { key: 'a', ctrlKey: true });
    fireEvent.keyDown(within(card).getByRole('button', { name: 'Approve' }), {
      key: 'a',
    });
    expect(requests).toHaveLength(0);

    await userEvent.keyboard('r');
    expect(
      within(card).getByRole('textbox', { name: /Rejection reason/ }),
    ).toHaveFocus();
    await userEvent.click(within(card).getByRole('button', { name: 'Cancel' }));

    card.focus();
    await userEvent.keyboard('A');
    expect(requests[0]?.path).toBe('/api/questions/q-1/approve');
  });

  it('retires an approved question', async () => {
    const card = renderCard(question({ status: 'APPROVED' }));
    const requests = recordRequests(() =>
      HttpResponse.json(question({ status: 'RETIRED' })),
    );

    expect(card).not.toHaveAttribute('tabindex');
    await userEvent.click(within(card).getByRole('button', { name: 'Retire' }));

    expect(requests[0]?.path).toBe('/api/questions/q-1/retire');
  });

  it('shows a review error with a working retry', async () => {
    let calls = 0;
    server.use(
      http.post('*/api/questions/q-1/approve', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'X', message: 'Review failed' },
              { status: 409 },
            )
          : HttpResponse.json(question({ status: 'APPROVED' }));
      }),
    );
    const card = renderCard();

    await userEvent.click(
      within(card).getByRole('button', { name: 'Approve' }),
    );
    expect(await within(card).findByRole('alert')).toHaveTextContent(
      'Review failed',
    );
    await userEvent.click(within(card).getByRole('button', { name: 'Retry' }));

    expect(calls).toBe(2);
  });

  it('edits the question in the dialog', async () => {
    let body: unknown;
    server.use(
      http.put('*/api/questions/q-1', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          question({ stem: 'What do plants need for sugar?' }),
        );
      }),
    );
    const card = renderCard();

    await userEvent.click(within(card).getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit question' });
    const stem = within(dialog).getByRole('textbox', { name: /Question stem/ });
    await userEvent.clear(stem);
    await userEvent.type(stem, 'What do plants need for sugar?');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Save question' }),
    );

    expect(await screen.findByTestId('question-card')).toBeInTheDocument();
    expect(body).toMatchObject({
      stem: 'What do plants need for sugar?',
      options: ['Light', 'Salt', 'Sand', 'Iron'],
    });
  });
});
