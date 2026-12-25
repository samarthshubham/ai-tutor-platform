import { screen } from '@testing-library/react';
import { renderWithTheme } from '../test/render';
import { App } from './App';

describe('App', () => {
  it('shows the placeholder page in the main landmark', () => {
    renderWithTheme(<App />);

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'AI Tutor' }),
    ).toBeInTheDocument();
  });

  it('draws the brand mark with the card radius', () => {
    renderWithTheme(<App />);

    expect(screen.getByText('school')).toHaveStyle({ borderRadius: '16px' });
  });
});
