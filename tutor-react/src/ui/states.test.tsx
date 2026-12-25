import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithTheme } from '../test/render';
import { EmptyState } from './EmptyState';
import { ErrorBanner } from './ErrorBanner';
import { Loading } from './Loading';
import { PageHeader } from './PageHeader';
import { StatusChip } from './StatusChip';

describe('page states', () => {
  it('shows a page title, subtitle, leading part and actions', () => {
    renderWithTheme(
      <PageHeader
        title="Courses"
        subtitle="Your classes"
        leading={<span>back</span>}
      >
        <button type="button">New course</button>
      </PageHeader>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Courses' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Your classes')).toBeInTheDocument();
    expect(screen.getByText('back')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'New course' }),
    ).toBeInTheDocument();
  });

  it('announces loading with the default and a custom label', () => {
    const { rerender } = renderWithTheme(<Loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');

    rerender(<Loading variant="skeleton" label="Loading lessons…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading lessons…');
  });

  it('shows an empty state with an action', async () => {
    const onAction = vi.fn();
    renderWithTheme(
      <EmptyState
        title="No courses yet"
        message="Create one to start."
        actionLabel="New course"
        onAction={onAction}
      />,
    );

    expect(
      screen.getByRole('region', { name: 'No courses yet' }),
    ).toHaveTextContent('Create one to start.');
    expect(screen.getByText('inbox')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'New course' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('can leave out the empty state icon and action', () => {
    renderWithTheme(
      <EmptyState title="Nothing here" message="Try later." icon={null} />,
    );

    expect(screen.queryByText('inbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the API message in an alert with a working retry', async () => {
    const onRetry = vi.fn();
    renderWithTheme(
      <ErrorBanner
        title="Could not load courses"
        error={{
          status: 0,
          code: 'NETWORK',
          message: 'Cannot reach the server.',
        }}
        onRetry={onRetry}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not load courses');
    expect(alert).toHaveTextContent('Cannot reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('marks each chip with its tone', () => {
    renderWithTheme(
      <>
        <StatusChip>Draft</StatusChip>
        <StatusChip tone="success">Published</StatusChip>
      </>,
    );

    expect(screen.getByText('Draft').closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'neutral',
    );
    expect(
      screen.getByText('Published').closest('[data-tone]'),
    ).toHaveAttribute('data-tone', 'success');
  });
});
