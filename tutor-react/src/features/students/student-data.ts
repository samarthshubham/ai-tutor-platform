import { isApiError } from '../../api/errors';
import type { Course, PracticeSession, TopicMastery } from '../../api/models';
import { progressApi } from '../../api/progress-api';

export const DEVELOPING_MASTERY = 0.4;

export interface Enrollment {
  course: Course;
  mastery: TopicMastery[];
}

export async function enrolledMastery(
  studentId: string,
  courses: Course[],
): Promise<Enrollment[]> {
  const results = await Promise.all(
    courses.map(async (course) => {
      try {
        return {
          course,
          mastery: await progressApi.mastery(studentId, course.id),
        };
      } catch (error) {
        if (isApiError(error) && error.status === 404) {
          return null;
        }
        throw error;
      }
    }),
  );
  return results.filter((result) => result !== null);
}

export function lastStudentActivity(
  sessions: PracticeSession[],
): string | null {
  let latest: string | null = null;
  for (const session of sessions) {
    const times = session.items.flatMap(({ attempt }) => [
      attempt.draftSavedAt,
      attempt.submittedAt,
    ]);
    if (session.mode !== 'ASSIGNED') {
      times.push(session.createdAt);
    }
    for (const time of times) {
      if (time && (!latest || Date.parse(time) > Date.parse(latest))) {
        latest = time;
      }
    }
  }
  return latest;
}

export function studentInitials(displayName: string): string {
  return displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}
