import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ChatApi, ChatEvent, ChatMessage, SseClient } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ChatThread } from './chat-thread';

const prompt = 'Why are there tiny openings on leaves?';

async function thread(history: ChatMessage[] = []) {
  const reply = new Subject<ChatEvent>();
  const aborted = vi.fn();
  const stream = vi.fn().mockImplementation(
    () =>
      new Observable<ChatEvent>((subscriber) => {
        const subscription = reply.subscribe(subscriber);
        return () => {
          subscription.unsubscribe();
          aborted();
        };
      }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideRouter([]),
      { provide: SseClient, useValue: { stream } },
      { provide: AuthService, useValue: { accessToken: () => of('jwt') } },
    ],
  });
  const read = vi
    .spyOn(TestBed.inject(ChatApi), 'history')
    .mockReturnValue(of(history));
  const fixture = TestBed.createComponent(ChatThread);
  fixture.componentRef.setInput('conversationId', 'conversation-a');
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const textarea = element.querySelector('textarea') as HTMLTextAreaElement;
  return { fixture, element, textarea, stream, reply, aborted, read };
}

function type(textarea: HTMLTextAreaElement, text: string): void {
  textarea.value = text;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

function enter(textarea: HTMLTextAreaElement, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
    ...options,
  });
  textarea.dispatchEvent(event);
  return event;
}

function click(fixture: ComponentFixture<ChatThread>, label: string) {
  const element = fixture.nativeElement as HTMLElement;
  const button = Array.from(element.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  expect(button).toBeDefined();
  button?.click();
  fixture.detectChanges();
}

describe('ChatThread', () => {
  it('loads history and renders incremental, sanitised Markdown with sources and a completion announcement', async () => {
    const { element, fixture, read, reply, textarea } = await thread([
      {
        role: 'USER',
        text: 'Leaves and roots',
        createdAt: '2026-12-03T06:00:00Z',
      },
      {
        role: 'ASSISTANT',
        text: '**Roots** take in water.',
        createdAt: '2026-12-03T06:00:01Z',
      },
    ]);
    expect(read).toHaveBeenCalledWith('conversation-a');
    expect(element.querySelector('strong')?.textContent).toBe('Roots');
    type(textarea, prompt);
    expect(enter(textarea).defaultPrevented).toBe(true);
    fixture.detectChanges();
    expect(textarea.disabled).toBe(true);
    expect(element.textContent).toContain(prompt);
    expect(element.textContent).toContain('Stop');

    reply.next({ event: 'token', data: { text: 'Think about ' } });
    fixture.detectChanges();
    expect(element.textContent).toContain('Think about');
    expect(element.querySelector('[aria-live]')?.textContent?.trim()).toBe('');
    reply.next({
      event: 'token',
      data: { text: '**air**.<script>window.bad = 1</script>' },
    });
    reply.next({
      event: 'done',
      data: {
        sources: [{ lessonId: 'lesson-a', lessonTitle: 'Leaf structure' }],
      },
    });
    reply.complete();
    fixture.detectChanges();

    expect(element.querySelectorAll('strong')[1]?.textContent).toBe('air');
    expect(element.querySelector('script')).toBeNull();
    expect(element.querySelector('a')?.getAttribute('href')).toBe(
      '/lessons/lesson-a',
    );
    expect(element.querySelector('[aria-live]')?.textContent).toContain(
      'Think about',
    );
    expect(textarea.disabled).toBe(false);
  });

  it('leaves Shift+Enter and IME Enter to the input, and aborts while retaining the partial reply', async () => {
    const { element, fixture, textarea, reply, aborted, stream } =
      await thread();
    type(textarea, 'Try this\non two lines');
    expect(enter(textarea, { shiftKey: true }).defaultPrevented).toBe(false);
    expect(enter(textarea, { isComposing: true }).defaultPrevented).toBe(false);
    expect(stream).not.toHaveBeenCalled();
    click(fixture, 'Send');
    expect(stream.mock.calls[0][1].body).toBe(
      '{"text":"Try this\\non two lines"}',
    );
    reply.next({ event: 'token', data: { text: 'A partial reply' } });
    click(fixture, 'Stop');

    expect(aborted).toHaveBeenCalledTimes(1);
    expect(element.textContent).toContain('A partial reply');
    expect(element.textContent).toContain('Stopped');
    expect(textarea.disabled).toBe(false);
  });

  it('shows the rate-limit delay and retries a failed stream using the original prompt', async () => {
    const { element, fixture, textarea, stream, reply } = await thread();
    stream.mockReturnValueOnce(
      throwError(() => ({
        status: 429,
        message: 'Rate limit',
        retryAfterSeconds: 14,
      })),
    );
    type(textarea, prompt);
    click(fixture, 'Send');
    expect(element.querySelector('[role="alert"]')?.textContent).toBe(
      "You're sending messages too quickly. Try again in 14 seconds.",
    );
    click(fixture, 'Retry');
    reply.next({
      event: 'error',
      data: { code: 'AI_UNAVAILABLE', message: 'Try again shortly.' },
    });
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toBe(
      'Try again shortly.',
    );
    expect(stream.mock.calls[1][1].body).toBe(stream.mock.calls[0][1].body);
    expect(element.querySelectorAll('.student')).toHaveLength(1);
  });

  it('follows new text, yields when the student scrolls up, and resumes at the bottom', async () => {
    const { element, fixture, textarea, reply } = await thread();
    const messages = element.querySelector('.transcript') as HTMLElement;
    Object.defineProperties(messages, {
      clientHeight: { value: 100 },
      scrollHeight: { value: 500, writable: true },
    });
    type(textarea, prompt);
    click(fixture, 'Send');
    expect(messages.scrollTop).toBe(500);
    messages.scrollTop = 40;
    messages.dispatchEvent(new Event('scroll'));
    reply.next({ event: 'token', data: { text: 'First part' } });
    fixture.detectChanges();
    expect(messages.scrollTop).toBe(40);
    messages.scrollTop = 400;
    messages.dispatchEvent(new Event('scroll'));
    reply.next({ event: 'token', data: { text: ' and the rest' } });
    fixture.detectChanges();
    expect(messages.scrollTop).toBe(500);
  });

  it('aborts the reply when the thread is destroyed', async () => {
    const { fixture, textarea, aborted } = await thread();
    type(textarea, prompt);
    click(fixture, 'Send');
    fixture.destroy();
    expect(aborted).toHaveBeenCalledTimes(1);
  });
});
