import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderWithTheme } from '../test/render';
import { useConfirm } from './confirm-context';
import { ConfirmProvider } from './ConfirmProvider';

function DeleteButton() {
  const confirm = useConfirm();
  const [result, setResult] = useState('none');
  const ask = async () => {
    const confirmed = await confirm({
      title: 'Delete topic?',
      message: 'Questions in this topic stay.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      icon: 'delete',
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

function renderDialog() {
  return renderWithTheme(
    <ConfirmProvider>
      <DeleteButton />
    </ConfirmProvider>,
  );
}

describe('ConfirmProvider', () => {
  it('resolves true when the user confirms', async () => {
    renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Delete topic' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete topic?' });
    expect(dialog).toHaveAccessibleDescription('Questions in this topic stay.');
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('true')).toBeInTheDocument();
  });

  it('resolves false on Cancel', async () => {
    renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Delete topic' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel' }),
    );

    expect(await screen.findByText('false')).toBeInTheDocument();
  });

  it('closes on Escape and returns focus to its trigger', async () => {
    renderDialog();
    const trigger = screen.getByRole('button', { name: 'Delete topic' });

    await userEvent.click(trigger);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');

    expect(await screen.findByText('false')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveFocus();
  });

  it('puts Cancel before the destructive action', async () => {
    renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Delete topic' }));
    await screen.findByRole('dialog');
    const buttons = screen
      .getAllByRole('button')
      .filter((b) => b.closest('[role="dialog"]'));

    expect(buttons.map((b) => b.textContent)).toEqual(['Cancel', 'Delete']);
  });

  it('fails clearly outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderWithTheme(<DeleteButton />)).toThrow(
      'useConfirm must be used inside ConfirmProvider',
    );
  });
});
