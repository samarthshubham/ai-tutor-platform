import { apiDelete, apiGet, apiPost } from './http';
import type { ChatConversation, ChatEvent, ChatMessage } from './models';
import { streamSse } from './sse';

const conversations = '/api/chat/conversations';
const CHAT_EVENTS = new Set(['token', 'done', 'error']);

export const chatApi = {
  list: () => apiGet<ChatConversation[]>(conversations),
  create: (courseId: string) =>
    apiPost<ChatConversation>(conversations, { courseId }),
  history: (id: string) =>
    apiGet<ChatMessage[]>(`${conversations}/${id}/messages`),
  delete: (id: string) => apiDelete(`${conversations}/${id}`),
  async *send(
    id: string,
    text: string,
    signal: AbortSignal,
  ): AsyncGenerator<ChatEvent> {
    const events = streamSse<ChatEvent['data']>(
      `${conversations}/${id}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal,
      },
    );
    for await (const event of events) {
      if (CHAT_EVENTS.has(event.event)) {
        yield event as ChatEvent;
      }
    }
  },
};
