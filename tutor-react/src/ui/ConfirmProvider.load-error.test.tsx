import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderWithTheme } from '../test/render';
import { useConfirm } from './confirm-context';
import { ConfirmProvider } from './ConfirmProvider';

vi.mock('./ConfirmDialog', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

function DeleteButton() {
  const confirm = useConfirm();
  const [result, setResult] = useState('none');
  const ask = async () => {
    const confirmed = await confirm({
      title: 'Delete topic?',
      message: 'Questions in this topic stay.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
    });
    setResult(String(confirmed));
  };
  return (
    <>
      <button type="button" onClick={() => void ask()}>
        Delete topic
      </button>
      <output>{result}</output>
    </>
  );
}

describe('ConfirmProvider when the dialog cannot load', () => {
  it('declines the confirm and keeps the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithTheme(
      <ConfirmProvider>
        <DeleteButton />
      </ConfirmProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Delete topic' }));

    expect(await screen.findByText('false')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete topic' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
