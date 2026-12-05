import { TestBed } from '@angular/core/testing';
import { Loading } from './loading';

describe('Loading', () => {
  async function render(
    label?: string,
    variant: 'spinner' | 'skeleton' = 'spinner',
  ) {
    const fixture = TestBed.createComponent(Loading);
    fixture.componentRef.setInput('variant', variant);
    if (label !== undefined) {
      fixture.componentRef.setInput('label', label);
    }
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('should announce a default loading status', async () => {
    const el = await render();

    const status = el.querySelector('[role="status"]');
    expect(status?.textContent?.trim()).toBe('Loading…');
    expect(el.querySelector('mat-progress-spinner')).not.toBeNull();
  });

  it('announces the loading status and hides the skeleton from assistive technology', async () => {
    const el = await render('Loading courses…', 'skeleton');
    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Loading courses…',
    );
    expect(el.querySelector('.skeleton')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(el.querySelector('mat-progress-spinner')).toBeNull();
  });

  it('should show a custom label', async () => {
    const el = await render('Loading courses…');

    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Loading courses…',
    );
  });
});
