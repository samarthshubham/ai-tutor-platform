import { screen } from '@testing-library/react';
import { renderWithTheme } from '../test/render';
import { BrandMark } from './BrandMark';

describe('BrandMark', () => {
  it('uses the card radius and stays hidden from screen readers', () => {
    renderWithTheme(<BrandMark />);

    const mark = screen.getByText('school');
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(mark).toHaveStyle({ borderRadius: '16px' });
  });
});
