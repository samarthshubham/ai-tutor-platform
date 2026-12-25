import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { renderWithTheme } from '../test/render';
import { ConfirmProvider } from '../ui/ConfirmProvider';
import { useUnsavedChangesBlocker } from './use-unsaved-changes-blocker';

function Editor() {
  const [dirty, setDirty] = useState(false);
  useUnsavedChangesBlocker(dirty, {
    title: 'Discard unsaved changes?',
    message: 'Leave this lesson and discard unsaved changes?',
    cancelLabel: 'Keep editing',
    confirmLabel: 'Discard',
  });
  return (
    <>
      <h1>Editor</h1>
      <button type="button" onClick={() => setDirty(true)}>
        Type
      </button>
      <Link to="/courses">Courses</Link>
    </>
  );
}

function renderEditor() {
  const router = createMemoryRouter(
    [
      { path: '/edit', element: <Editor /> },
      { path: '/courses', element: <h1>Courses</h1> },
    ],
    { initialEntries: ['/edit'] },
  );
  renderWithTheme(
    <ConfirmProvider>
      <RouterProvider router={router} />
    </ConfirmProvider>,
  );
}

describe('useUnsavedChangesBlocker', () => {
  it('navigates without asking when nothing changed', async () => {
    renderEditor();

    await userEvent.click(screen.getByRole('link', { name: 'Courses' }));

    expect(
      screen.getByRole('heading', { name: 'Courses' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays on the page when the user keeps editing', async () => {
    renderEditor();

    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    await userEvent.click(screen.getByRole('link', { name: 'Courses' }));
    expect(
      await screen.findByRole('dialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }));

    expect(
      await screen.findByRole('heading', { name: 'Editor' }),
    ).toBeInTheDocument();
  });

  it('leaves when the user discards', async () => {
    renderEditor();

    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    await userEvent.click(screen.getByRole('link', { name: 'Courses' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Discard' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Courses' }),
    ).toBeInTheDocument();
  });

  it('asks the browser to confirm a reload only while dirty', async () => {
    renderEditor();
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});
