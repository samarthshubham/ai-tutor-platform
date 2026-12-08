import { TestBed } from '@angular/core/testing';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogRef,
} from '@angular/material/dialog';
import { firstValueFrom, of } from 'rxjs';
import { ConfirmDialog, confirmDestructiveAction } from './confirm-dialog';

const data = {
  title: 'Discard unsaved changes?',
  message: 'Leave this lesson and discard unsaved changes?',
  cancelLabel: 'Keep editing',
  confirmLabel: 'Discard',
};

describe('ConfirmDialog', () => {
  it.each([
    ['Keep editing', false],
    ['Discard', true],
  ])('closes with the choice for %s', async (label, result) => {
    const close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(ConfirmDialog);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent?.trim()).toBe(data.title);
    expect(el.querySelector('mat-dialog-content')?.textContent?.trim()).toBe(
      data.message,
    );
    const button = Array.from(el.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === label,
    );
    expect(button).toBeDefined();
    button?.click();
    expect(close).toHaveBeenCalledWith(result);
  });

  it('shows an optional icon above the title', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { ...data, icon: 'delete' } },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ConfirmDialog);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.icon mat-icon')?.textContent).toBe('delete');
  });

  it('treats dismissal as cancellation', async () => {
    const dialog = {
      open: vi.fn().mockReturnValue({ afterClosed: () => of(undefined) }),
    };
    expect(
      await firstValueFrom(
        confirmDestructiveAction(dialog as unknown as MatDialog, data),
      ),
    ).toBe(false);
  });
});
