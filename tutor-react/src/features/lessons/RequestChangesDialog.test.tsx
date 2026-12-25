import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithTheme } from '../../test/render';
import { RequestChangesDialog } from './RequestChangesDialog';

function renderDialog() {
  const onSend = vi.fn();
  const onClose = vi.fn();
  renderWithTheme(
    <RequestChangesDialog
      open
      lessonTitle="Photosynthesis"
      onClose={onClose}
      onSend={onSend}
    />,
  );
  return { onSend, onClose };
}

describe('RequestChangesDialog', () => {
  it('counts characters against the limit and sends the trimmed comment', async () => {
    const { onSend } = renderDialog();

    expect(
      screen.getByRole('dialog', { name: 'Request changes' }),
    ).toHaveTextContent('“Photosynthesis” goes back to the author');
    expect(screen.getByText('0 / 2000')).toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Send back' });
    expect(send).toBeDisabled();

    await userEvent.type(
      screen.getByRole('textbox', { name: /Reviewer comment/ }),
      '  Add an example.  ',
    );

    expect(screen.getByText('19 / 2000')).toBeInTheDocument();
    await userEvent.click(send);
    expect(onSend).toHaveBeenCalledWith('Add an example.');
  });

  it('keeps Send back disabled for a blank comment', async () => {
    renderDialog();

    await userEvent.type(
      screen.getByRole('textbox', { name: /Reviewer comment/ }),
      '   ',
    );

    expect(screen.getByRole('button', { name: 'Send back' })).toBeDisabled();
  });

  it('closes on Cancel without sending', async () => {
    const { onSend, onClose } = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalled();
    expect(onSend).not.toHaveBeenCalled();
  });
});
