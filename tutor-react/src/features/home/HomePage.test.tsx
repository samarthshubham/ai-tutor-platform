import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { renderWithTheme } from '../../test/render';
import { server } from '../../test/server';
import { SessionProviders } from '../../test/session';
import { HomePage } from './HomePage';

function renderHome() {
  renderWithTheme(
    <SessionProviders>
      <HomePage />
    </SessionProviders>,
  );
}

describe('HomePage', () => {
  it('shows the API status and the username', async () => {
    server.use(
      http.get('*/actuator/health', () => HttpResponse.json({ status: 'UP' })),
    );
    renderHome();

    expect(screen.getByRole('status')).toHaveTextContent('Checking the API…');
    expect(await screen.findByTestId('api-status')).toHaveTextContent('Up');
    expect(screen.getByText('teacher1')).toBeInTheDocument();
  });

  it('shows another status as it is', async () => {
    server.use(
      http.get('*/actuator/health', () =>
        HttpResponse.json({ status: 'DOWN' }),
      ),
    );
    renderHome();

    expect(await screen.findByTestId('api-status')).toHaveTextContent('DOWN');
  });

  it('shows the error with a working retry', async () => {
    let calls = 0;
    server.use(
      http.get('*/actuator/health', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.error()
          : HttpResponse.json({ status: 'UP' });
      }),
    );
    renderHome();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot reach the server.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('api-status')).toHaveTextContent('Up');
  });
});
