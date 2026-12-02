import {
  Course,
  CourseProgress,
  StudentProgress,
  TopicMastery,
  UserSummary,
} from '@tutor-web/api';

export const course: Course = {
  id: 'course',
  title: 'Science',
  subject: 'Science',
  gradeLevel: 8,
  teacherId: 'teacher',
  teacherName: 'Tara Teacher',
  status: 'ACTIVE',
  description: null,
  topics: [{ id: 'topic', name: 'Photosynthesis', position: 1 }],
};

export const sam: UserSummary = {
  id: 'student',
  displayName: 'Sam Student',
  role: 'STUDENT',
};
export const sara: UserSummary = {
  id: 'sara',
  displayName: 'Sara Student',
  role: 'STUDENT',
};

export const mastery: TopicMastery[] = [
  {
    topicId: 'topic',
    topicName: 'Photosynthesis',
    mastery: 0.37,
    band: 'BEGINNING',
    attempts: 2,
    updatedAt: '2026-11-30T11:15:00Z',
  },
];
export const summary: StudentProgress = {
  studentId: sam.id,
  courseId: course.id,
  sessionsCompleted: 1,
  attemptsGraded: 2,
  averageScore: 45,
  scoreByDay: [
    { date: '2026-11-30', averageScore: 60, attempts: 1 },
    { date: '2026-11-28', averageScore: 30, attempts: 1 },
  ],
  weakTopics: mastery,
  recentAttempts: [
    {
      attemptId: 'attempt',
      topicName: 'Photosynthesis',
      questionStem: 'Which part of the leaf admits carbon dioxide?',
      score: 60,
      gradedAt: '2026-11-30T11:15:00Z',
    },
  ],
};
export const classProgress: CourseProgress = {
  courseId: course.id,
  students: 2,
  topics: [
    {
      topicId: 'topic',
      topicName: 'Photosynthesis',
      averageMastery: 0.37,
      studentsBelowDeveloping: 1,
    },
  ],
  studentSummaries: [
    {
      studentId: sam.id,
      displayName: sam.displayName,
      averageMastery: 0.37,
      attemptsGraded: 2,
      lastActiveAt: '2026-11-30T11:15:00Z',
    },
    {
      studentId: sara.id,
      displayName: sara.displayName,
      averageMastery: 0,
      attemptsGraded: 0,
      lastActiveAt: null,
    },
  ],
};
