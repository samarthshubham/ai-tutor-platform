import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithTheme } from '../test/render';
import { Pagination } from './Pagination';

const page = (number: number, totalPages: number) => ({
  content: [],
  page: number,
  size: 20,
  totalElements: totalPages * 20,
  totalPages,
});

describe('Pagination', () => {
  it('is hidden for a single first page', () => {
    renderWithTheme(<Pagination page={page(0, 1)} onNavigate={vi.fn()} />);

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('moves between pages and disables the ends', async () => {
    const onNavigate = vi.fn();
    renderWithTheme(<Pagination page={page(0, 3)} onNavigate={onNavigate} />);

    expect(
      screen.getByRole('navigation', { name: 'Pagination' }),
    ).toHaveTextContent('Page 1 of 3');
    expect(
      screen.getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onNavigate).toHaveBeenCalledWith(1);
  });

  it('goes back from the last page', async () => {
    const onNavigate = vi.fn();
    renderWithTheme(<Pagination page={page(2, 3)} onNavigate={onNavigate} />);

    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    await userEvent.click(
      screen.getByRole('button', { name: 'Previous page' }),
    );
    expect(onNavigate).toHaveBeenCalledWith(1);
  });
});
