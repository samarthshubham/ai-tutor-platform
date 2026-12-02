export interface WeakTopic {
  topicId: string;
  topicName: string;
  mastery: number;
}

export interface TopicMastery extends WeakTopic {
  band: 'BEGINNING' | 'DEVELOPING' | 'SECURE';
  attempts: number;
  updatedAt: string;
}

export interface DailyScore {
  date: string;
  averageScore: number;
  attempts: number;
}

export interface RecentAttempt {
  attemptId: string;
  questionStem: string;
  topicName: string;
  score: number;
  gradedAt: string;
}

export interface StudentProgress {
  studentId: string;
  courseId: string;
  sessionsCompleted: number;
  attemptsGraded: number;
  averageScore: number;
  scoreByDay: DailyScore[];
  weakTopics: WeakTopic[];
  recentAttempts: RecentAttempt[];
}

export interface StudentSummary {
  studentId: string;
  displayName: string;
  averageMastery: number;
  attemptsGraded: number;
  lastActiveAt: string | null;
}

export interface CourseProgress {
  courseId: string;
  students: number;
  topics: {
    topicId: string;
    topicName: string;
    averageMastery: number;
    studentsBelowDeveloping: number;
  }[];
  studentSummaries: StudentSummary[];
}
