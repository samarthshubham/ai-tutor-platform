import type { SeedApi } from './api-client';
import { DEMO_QUESTIONS } from './demo-questions';
type Student = 'student1' | 'student2';
type Topic = 'Photosynthesis' | 'Respiration';
interface Session {
  id: string;
  courseId: string;
  mode: string;
  status: string;
  items: {
    question: { type: string; topicId: string; stem: string };
    attempt: {
      id: string;
      status: string;
      draftSavedAt: string | null;
      draftText: string | null;
      answerText: string | null;
      selectedOption: number | null;
    };
  }[];
}

export async function prepareDemoPractice(
  api: Pick<SeedApi, 'find' | 'get' | 'post' | 'put'>,
  readContent: (name: string) => Promise<string>,
) {
  const course = await api.find<{
    id: string;
    title: string;
    topics: { id: string; name: string }[];
  }>('teacher1', '/courses', (c) => c.title === 'Grade 8 Science');
  if (!course)
    throw new Error('Prepare Grade 8 Science before seeding practice.');
  let graded = 0;
  let drafts = 0;
  for (const [student, topicName] of [
    ['student1', 'Photosynthesis'],
    ['student1', 'Respiration'],
    ['student2', 'Photosynthesis'],
  ] as const satisfies readonly (readonly [Student, Topic])[]) {
    const topic = course.topics.find((t) => t.name === topicName);
    if (!topic)
      throw new Error('Prepare ' + topicName + ' before seeding practice.');
    const questions = DEMO_QUESTIONS[topicName];
    const isTopicSession = (s: Session) =>
      s.courseId === course.id &&
      s.mode === 'SELF' &&
      s.items.length > 0 &&
      s.items.every(
        (i) =>
          i.question.topicId === topic.id &&
          questions.some((q) => q.stem === i.question.stem),
      ) &&
      (student === 'student1' || s.status === 'IN_PROGRESS');
    const expected = new Map<
      string,
      { selectedOption?: number; answerText?: string }
    >();
    const saraDraft =
      student === 'student2'
        ? (await readContent('answers/sara-draft')).trim()
        : null;
    if (student === 'student1') {
      for (const q of questions) {
        expected.set(
          q.stem,
          q.correctOption === undefined
            ? {
                answerText: (
                  await readContent(
                    'answers/' +
                      topicName.toLowerCase() +
                      '-' +
                      q.type.toLowerCase(),
                  )
                ).trim(),
              }
            : {
                selectedOption:
                  topicName === 'Photosynthesis'
                    ? q.correctOption
                    : (q.correctOption + 1) % 4,
              },
        );
      }
    }
    const isSeedSession = (s: Session) => {
      if (!isTopicSession(s)) return false;
      if (student === 'student2')
        return s.items.some(
          (i) =>
            i.attempt.draftText === saraDraft && i.attempt.status === 'DRAFT',
        );
      const submitted = s.items.filter((i) => i.attempt.status !== 'DRAFT');
      return (
        submitted.length > 0 &&
        s.items.every((i) => {
          if (i.attempt.status === 'DRAFT') return !i.attempt.draftSavedAt;
          const answer = expected.get(i.question.stem);
          return answer?.selectedOption !== undefined
            ? i.attempt.selectedOption === answer.selectedOption
            : i.attempt.answerText === answer?.answerText;
        })
      );
    };
    let session =
      (await api.find<Session>(student, '/practice-sessions', isSeedSession)) ??
      (await api.post<Session>(student, '/practice-sessions', {
        courseId: course.id,
        topicId: topic.id,
        mode: 'SELF',
        questionCount: 4,
      }));
    if (!isTopicSession(session))
      throw new Error(
        'Expected the prepared demo questions for ' + topicName + '.',
      );
    if (student === 'student2') {
      const item = session.items.find(
        (i) => i.question.type !== 'MCQ' && i.attempt.status === 'DRAFT',
      );
      if (!item) throw new Error('Expected an open written attempt for Sara.');
      if (!item.attempt.draftSavedAt)
        await api.put(student, '/attempts/' + item.attempt.id + '/draft', {
          draftText: saraDraft,
        });
      drafts++;
      continue;
    }
    for (const item of session.items.filter(
      (i) => i.attempt.status === 'DRAFT',
    )) {
      const answer = expected.get(item.question.stem);
      if (!answer)
        throw new Error('Missing demo answer for ' + item.question.stem);
      await api.post(
        student,
        '/attempts/' + item.attempt.id + '/submit',
        answer,
      );
    }
    const end = Date.now() + 120_000;
    while (session.status !== 'GRADED') {
      session = await api.get<Session>(
        student,
        '/practice-sessions/' + session.id,
      );
      if (session.items.some((i) => i.attempt.status === 'GRADING_FAILED'))
        throw new Error('Grading failed for ' + topicName);
      if (session.status === 'GRADED') break;
      if (Date.now() >= end)
        throw new Error('Timed out waiting for grades for ' + topicName);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    graded++;
  }
  return { gradedSessions: graded, draftSessions: drafts };
}

export const RESPIRATION_ASSIGNMENT = 'Respiration follow-up practice';

export async function prepareDemoAssignment(
  api: Pick<SeedApi, 'find' | 'get' | 'post'>,
) {
  const course = await api.find<{
    id: string;
    title: string;
    topics: { id: string; name: string }[];
  }>('tutor1', '/courses', (c) => c.title === 'Grade 8 Science');
  const topic = course?.topics.find((t) => t.name === 'Respiration');
  if (!course || !topic)
    throw new Error('Prepare Respiration before seeding the assignment.');

  const existing = await api.find<Session & { title: string }>(
    'student1',
    '/practice-sessions',
    (s) =>
      s.courseId === course.id &&
      s.mode === 'ASSIGNED' &&
      s.title === RESPIRATION_ASSIGNMENT,
  );
  if (existing) return 1;

  const query = new URLSearchParams({
    courseId: course.id,
    topicId: topic.id,
    status: 'APPROVED',
    source: 'MANUAL',
  });
  const questions = await api.get<{ content: { id: string; stem: string }[] }>(
    'tutor1',
    `/questions?${query}`,
  );
  const questionIds = DEMO_QUESTIONS.Respiration.slice(0, 3).map((question) => {
    const result = questions.content.find((q) => q.stem === question.stem);
    if (!result)
      throw new Error(
        'Prepare all Respiration questions before seeding the assignment.',
      );
    return result.id;
  });
  const student = await api.get<{ id: string }>('student1', '/me');
  await api.post('tutor1', '/practice-assignments', {
    studentId: student.id,
    courseId: course.id,
    title: RESPIRATION_ASSIGNMENT,
    questionIds,
    dueAt: null,
  });
  return 1;
}
