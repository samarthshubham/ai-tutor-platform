export interface ChatConversation {
  id: string;
  courseId: string;
  title: string;
  createdAt: string;
}

export interface ChatMessage {
  role: 'USER' | 'ASSISTANT';
  text: string;
  createdAt: string;
}

export interface ChatSource {
  lessonId: string;
  lessonTitle: string;
}

export type ChatEvent =
  | { event: 'token'; data: { text: string } }
  | { event: 'done'; data: { sources: ChatSource[] } }
  | { event: 'error'; data: { code: string; message: string } };
