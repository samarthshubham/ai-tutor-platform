import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { filter, Observable } from 'rxjs';
import { ChatConversation, ChatEvent, ChatMessage } from './chat';
import { SseClient } from './sse-client';

const conversations = '/api/chat/conversations';

@Injectable({ providedIn: 'root' })
export class ChatApi {
  private readonly http = inject(HttpClient);
  private readonly sse = inject(SseClient);

  list() {
    return this.http.get<ChatConversation[]>(conversations);
  }

  create(courseId: string) {
    return this.http.post<ChatConversation>(conversations, { courseId });
  }

  history(id: string) {
    return this.http.get<ChatMessage[]>(`${conversations}/${id}/messages`);
  }

  delete(id: string) {
    return this.http.delete<void>(`${conversations}/${id}`);
  }

  send(id: string, text: string, token: string): Observable<ChatEvent> {
    return this.sse
      .stream<ChatEvent['data']>(`${conversations}/${id}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      })
      .pipe(
        filter(
          (event): event is ChatEvent =>
            event.event === 'token' ||
            event.event === 'done' ||
            event.event === 'error',
        ),
      );
  }
}
