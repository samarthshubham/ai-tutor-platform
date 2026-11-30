import { describe, it, expect, vi } from 'vitest';
import type { SeedApi } from './api-client';
import { DEMO_QUESTIONS } from './demo-questions';
import {
  prepareDemoAssignment,
  prepareDemoPractice,
  RESPIRATION_ASSIGNMENT,
} from './demo-practice';

function school() {
  const course = {
    id: 'science',
    title: 'Grade 8 Science',
    topics: ['Photosynthesis', 'Respiration'].map((name) => ({
      name,
      id: name,
    })),
  };
  const sessions: {
    id: string;
    mode: string;
    courseId: string;
    student: string;
    status: string;
    items: {
      question: { stem: string; topicId: string; type: string };
      attempt: {
        id: string;
        status: string;
        draftSavedAt: string | null;
        draftText?: string;
        answerText?: string;
        selectedOption?: number;
      };
    }[];
  }[] = [];
  const find = vi.fn(async (student, path, match) =>
    path === '/courses'
      ? course
      : sessions.find((s) => s.student === student && match(s)),
  );
  const post = vi.fn(async (student, path, body) => {
    if (path === '/practice-sessions') {
      const topic = body.topicId as 'Photosynthesis' | 'Respiration';
      const id = student + topic;
      const session = {
        id,
        mode: 'SELF',
        student,
        courseId: course.id,
        status: 'IN_PROGRESS',
        items: DEMO_QUESTIONS[topic].map((q, index) => ({
          question: { type: q.type, topicId: topic, stem: q.stem },
          attempt: { id: id + index, status: 'DRAFT', draftSavedAt: null },
        })),
      };
      sessions.push(session);
      return structuredClone(session);
    }
    const id = path.split('/')[2];
    const s = sessions.find((s) => s.items.some((i) => i.attempt.id === id));
    const item = s?.items.find((i) => i.attempt.id === id);
    if (!s || !item) throw Error('Unknown attempt');
    Object.assign(item.attempt, body);
    item.attempt.status = 'GRADED';
    if (s.items.every((i) => i.attempt.status === 'GRADED'))
      s.status = 'GRADED';
    return item.attempt;
  });
  const get = vi.fn(async (_student, path) =>
    sessions.find((s) => s.id === path.split('/').at(-1)),
  );
  const put = vi.fn(async (_student, path, body) => {
    const item = sessions
      .flatMap((s) => s.items)
      .find((i) => i.attempt.id === path.split('/')[2]);
    if (item) {
      item.attempt.draftSavedAt = 'today';
      Object.assign(item.attempt, body);
    }
  });
  const api = { find, post, get, put } as unknown as SeedApi;
  return { api, sessions, post, put, find, get };
}
describe('practice seed', () => {
  it('prepares the two scored sessions and one saved written draft, with zero writes on a second pass', async () => {
    const { api, post, put, sessions } = school();
    const read = vi.fn(async (name) => 'Answer for ' + name);
    const counts = { gradedSessions: 2, draftSessions: 1 };
    expect(await prepareDemoPractice(api, read)).toEqual(counts);
    expect(read).toHaveBeenCalledTimes(5);
    expect(
      post.mock.calls.filter(([, p]) => p.endsWith('/submit')),
    ).toHaveLength(8);
    expect(put).toHaveBeenCalledOnce();
    expect(sessions.map((s) => s.status)).toEqual([
      'GRADED',
      'GRADED',
      'IN_PROGRESS',
    ]);
    post.mockClear();
    put.mockClear();
    read.mockClear();
    expect(await prepareDemoPractice(api, read)).toEqual(counts);
    expect(post).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledTimes(5);
  });
  it('reports a missing prerequisite', async () => {
    const { api, find } = school();
    find.mockResolvedValueOnce(undefined);
    await expect(prepareDemoPractice(api, async () => '')).rejects.toThrow(
      'Prepare Grade 8 Science',
    );
  });
  it('reports a failed grade while polling', async () => {
    const { api, get } = school();
    get.mockResolvedValueOnce({
      items: [{ attempt: { status: 'GRADING_FAILED' } }],
    } as never);
    await expect(prepareDemoPractice(api, async () => '')).rejects.toThrow(
      'Grading failed',
    );
  });
});

describe('practice assignment seed', () => {
  it('assigns the same three Respiration questions once across seed passes', async () => {
    const course = {
      id: 'science',
      title: 'Grade 8 Science',
      topics: [{ id: 'respiration', name: 'Respiration' }],
    };
    const questions = DEMO_QUESTIONS.Respiration.map((q, index) => ({
      id: 'question-' + index,
      stem: q.stem,
    }));
    const assignments: { title: string; courseId: string; mode: string }[] = [];
    const api = {
      find: vi.fn(async (_user, path, predicate) =>
        path === '/courses' ? course : assignments.find(predicate),
      ),
      get: vi.fn(async (_user, path) =>
        path === '/me' ? { id: 'sam' } : { content: questions },
      ),
      post: vi.fn(async (_user, _path, body) => {
        assignments.push({ ...body, mode: 'ASSIGNED' });
      }),
    };

    expect(await prepareDemoAssignment(api as unknown as SeedApi)).toBe(1);
    expect(await prepareDemoAssignment(api as unknown as SeedApi)).toBe(1);
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      'tutor1',
      '/practice-assignments',
      {
        courseId: course.id,
        studentId: 'sam',
        title: RESPIRATION_ASSIGNMENT,
        questionIds: questions.slice(0, 3).map((q) => q.id),
        dueAt: null,
      },
    );
  });
});
