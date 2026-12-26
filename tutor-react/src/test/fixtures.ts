import type {
  Course,
  CourseProgress,
  Question,
  QuestionGenerationJob,
  LessonIndexStatus,
  Notification,
  Page,
  PracticeAttempt,
  PracticeGrade,
  PracticeItem,
  PracticeSession,
  StudentProgress,
  TopicMastery,
  PublishedLesson,
  StaffLesson,
} from '../api/models';

export function pageOf<T>(
  content: T[],
  overrides: Partial<Page<T>> = {},
): Page<T> {
  return {
    content,
    page: 0,
    size: 20,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
    ...overrides,
  };
}

export function course(overrides: Partial<Course> = {}): Course {
  return {
    id: 'c-1',
    title: 'Plant Science',
    subject: 'Science',
    gradeLevel: 8,
    description: 'How plants grow.',
    teacherId: 't-1',
    teacherName: 'Tara Teacher',
    status: 'ACTIVE',
    topics: [
      { id: 'tp-2', name: 'Roots', position: 2 },
      { id: 'tp-1', name: 'Light', position: 1 },
    ],
    ...overrides,
  };
}

export function staffLesson(overrides: Partial<StaffLesson> = {}): StaffLesson {
  return {
    id: 'l-1',
    courseId: 'c-1',
    topicId: 'tp-1',
    title: 'Photosynthesis',
    bodyMarkdown: '## Plants use light',
    status: 'DRAFT',
    publishedVersion: null,
    reviewComment: null,
    authorId: 't-1',
    updatedAt: '2026-12-20T10:00:00Z',
    publishedAt: null,
    ...overrides,
  };
}

export function publishedLesson(
  overrides: Partial<PublishedLesson> = {},
): PublishedLesson {
  return {
    id: 'l-1',
    courseId: 'c-1',
    topicId: 'tp-1',
    title: 'Photosynthesis',
    bodyMarkdown: '## Plants use light',
    version: 1,
    publishedAt: '2026-12-21T10:00:00Z',
    ...overrides,
  };
}

export function indexStatus(
  overrides: Partial<LessonIndexStatus> = {},
): LessonIndexStatus {
  return {
    lessonId: 'l-1',
    version: 1,
    status: 'INDEXED',
    chunkCount: 3,
    indexedAt: '2026-12-21T10:00:00Z',
    error: null,
    ...overrides,
  };
}

export function itemAt<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`No item at ${index}`);
  }
  return item;
}

export function question(overrides: Partial<Question> = {}): Question {
  return {
    id: 'q-1',
    courseId: 'c-1',
    topicId: 'tp-1',
    lessonId: 'l-1',
    type: 'MCQ',
    difficulty: 3,
    stem: 'What do plants need to make sugar?',
    options: ['Light', 'Salt', 'Sand', 'Iron'],
    correctOption: 0,
    referenceAnswer: null,
    rubric: null,
    source: 'AI',
    status: 'DRAFT',
    promptVersion: 'v1',
    sourceChunkIds: null,
    rejectReason: null,
    createdAt: '2026-12-20T10:00:00Z',
    ...overrides,
  };
}

export function writtenQuestion(overrides: Partial<Question> = {}): Question {
  return question({
    id: 'q-2',
    type: 'WRITING',
    stem: 'Explain how leaves make food.',
    options: null,
    correctOption: null,
    referenceAnswer:
      'Leaves use light to turn water and carbon dioxide into sugar.',
    rubric: [
      { criterion: 'Names light', maxPoints: 2 },
      { criterion: 'Names sugar', maxPoints: 1 },
    ],
    source: 'MANUAL',
    ...overrides,
  });
}

export function generationJob(
  overrides: Partial<QuestionGenerationJob> = {},
): QuestionGenerationJob {
  return {
    id: 'j-1',
    lessonId: 'l-1',
    topicId: 'tp-1',
    type: 'MCQ',
    difficulty: 3,
    count: 2,
    status: 'PENDING',
    createdCount: 0,
    skippedDuplicates: 0,
    error: null,
    createdAt: '2026-12-20T10:00:00Z',
    finishedAt: null,
    ...overrides,
  };
}

export function attempt(
  overrides: Partial<PracticeAttempt> = {},
): PracticeAttempt {
  return {
    id: 'a-1',
    status: 'DRAFT',
    draftText: null,
    selectedOption: null,
    answerText: null,
    draftSavedAt: null,
    submittedAt: null,
    grade: null,
    ...overrides,
  };
}

export function grade(overrides: Partial<PracticeGrade> = {}): PracticeGrade {
  return {
    id: 'g-1',
    source: 'AI',
    score: 75,
    feedback: 'Name the **gas** that enters.',
    perCriterion: [
      { criterion: 'Names light', maxPoints: 2, points: 2, comment: 'Clear.' },
    ],
    misconceptions: ['Thinks roots make sugar'],
    gradedAt: '2026-12-20T11:00:00Z',
    graderName: null,
    ...overrides,
  };
}

export function writtenItem(
  overrides: Partial<PracticeAttempt> = {},
): PracticeItem {
  return {
    position: 1,
    question: {
      id: 'q-2',
      type: 'WRITING',
      difficulty: 3,
      stem: 'Explain how leaves make food.',
      options: null,
      topicId: 'tp-1',
      aiGenerated: false,
      awaitingReview: false,
    },
    attempt: attempt(overrides),
  };
}

export function choiceItem(
  overrides: Partial<PracticeAttempt> = {},
): PracticeItem {
  return {
    position: 2,
    question: {
      id: 'q-1',
      type: 'MCQ',
      difficulty: 3,
      stem: 'What do plants need to make sugar?',
      options: ['Light', 'Salt', 'Sand', 'Iron'],
      topicId: 'tp-1',
      aiGenerated: true,
      awaitingReview: true,
    },
    attempt: attempt({ id: 'a-2', ...overrides }),
  };
}

export function practiceSession(
  overrides: Partial<PracticeSession> = {},
): PracticeSession {
  return {
    id: 's-1',
    studentId: 'u-student',
    courseId: 'c-1',
    mode: 'SELF',
    title: 'Photosynthesis practice',
    status: 'IN_PROGRESS',
    assignedBy: null,
    dueAt: null,
    createdAt: '2026-12-20T10:00:00Z',
    completedAt: null,
    averageScore: null,
    items: [writtenItem(), choiceItem()],
    ...overrides,
  };
}

export function topicMastery(
  overrides: Partial<TopicMastery> = {},
): TopicMastery {
  return {
    topicId: 'tp-1',
    topicName: 'Light',
    mastery: 0.45,
    band: 'DEVELOPING',
    attempts: 3,
    updatedAt: '2026-12-20T11:00:00Z',
    ...overrides,
  };
}

export function studentProgress(
  overrides: Partial<StudentProgress> = {},
): StudentProgress {
  return {
    studentId: 'u-1',
    courseId: 'c-1',
    sessionsCompleted: 2,
    attemptsGraded: 5,
    averageScore: 72.5,
    scoreByDay: [
      { date: '2026-12-20', averageScore: 80, attempts: 2 },
      { date: '2026-12-18', averageScore: 60, attempts: 3 },
    ],
    weakTopics: [{ topicId: 'tp-2', topicName: 'Roots', mastery: 0.2 }],
    recentAttempts: [
      {
        attemptId: 'a-1',
        questionStem: 'Explain how leaves make food.',
        topicName: 'Light',
        score: 75,
        gradedAt: '2026-12-20T11:00:00Z',
      },
    ],
    ...overrides,
  };
}

export function courseProgress(
  overrides: Partial<CourseProgress> = {},
): CourseProgress {
  return {
    courseId: 'c-1',
    students: 3,
    topics: [
      {
        topicId: 'tp-1',
        topicName: 'Light',
        averageMastery: 0.3,
        studentsBelowDeveloping: 2,
      },
      {
        topicId: 'tp-2',
        topicName: 'Roots',
        averageMastery: 0.8,
        studentsBelowDeveloping: 0,
      },
    ],
    studentSummaries: [
      {
        studentId: 'st-1',
        displayName: 'Sam Student',
        averageMastery: 0.2,
        attemptsGraded: 4,
        lastActiveAt: '2026-12-20T10:00:00Z',
      },
      {
        studentId: 'st-2',
        displayName: 'Ada Able',
        averageMastery: 0.9,
        attemptsGraded: 6,
        lastActiveAt: '2026-12-21T10:00:00Z',
      },
      {
        studentId: 'st-3',
        displayName: 'Ben New',
        averageMastery: 0,
        attemptsGraded: 0,
        lastActiveAt: null,
      },
    ],
    ...overrides,
  };
}

export function notification(
  overrides: Partial<Notification> = {},
): Notification {
  return {
    id: 'n-1',
    type: 'PRACTICE_ASSIGNED',
    title: 'New practice assigned',
    body: 'Your tutor assigned Photosynthesis practice.',
    link: '/practice/s-1',
    readAt: null,
    createdAt: '2026-12-20T10:00:00Z',
    ...overrides,
  };
}
