import { TestBed } from '@angular/core/testing';
import { MatCard } from '@angular/material/card';
import { AuthService } from '@tutor-web/auth';
import { appConfig } from './app.config';

describe('Material card theme', () => {
  it('uses outlined cards by default', () => {
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        { provide: AuthService, useValue: { start: vi.fn() } },
      ],
    });

    const card = TestBed.createComponent(MatCard);

    expect(card.componentInstance.appearance).toBe('outlined');
  });
});
