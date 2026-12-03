import { apiRequestAs } from './api-client';

interface Course {
  title: string;
  status: string;
}

interface Lesson {
  id: string;
  courseId: string;
  status: string;
}

interface LessonPage {
  content: Lesson[];
  totalPages: number;
}

function ensureSuccess(status: number, operation: string): void {
  if (status !== 200) throw new Error(`${operation} returned HTTP ${status}`);
}

function archive(path: string) {
  return apiRequestAs('admin1', { method: 'POST', path }).then(({ status }) => {
    ensureSuccess(status, `Archive ${path}`);
  });
}

export function purgeJourneyCourse(courseId: string, expectedTitle: string) {
  if (!/^e2e-[a-z0-9]+-[a-z0-9]{4} .+$/.test(expectedTitle)) {
    throw new Error('Cleanup requires the full prefixed journey course title');
  }
  const coursePath = `/api/courses/${courseId}`;
  function archiveLessons(page: number) {
    return apiRequestAs<LessonPage>('admin1', {
      method: 'GET',
      path: `${coursePath}/lessons?size=100&page=${page}`,
    }).then(({ status, body }) => {
      ensureSuccess(status, 'List journey lessons');
      // Walk later pages first because archiving can remove items from a listing.
      if (page + 1 < body.totalPages) archiveLessons(page + 1);
      for (const lesson of body.content) {
        if (lesson.courseId !== courseId)
          throw new Error('Cleanup lesson belongs to another course');
        if (lesson.status !== 'ARCHIVED')
          archive(`/api/lessons/${lesson.id}/archive`);
      }
    });
  }

  return apiRequestAs<Course>('admin1', {
    method: 'GET',
    path: coursePath,
  }).then(({ status, body }) => {
    ensureSuccess(status, 'Read journey course');
    if (body.title !== expectedTitle)
      throw new Error('Cleanup requires the exact journey course title');
    archiveLessons(0);
    if (body.status !== 'ARCHIVED') archive(`${coursePath}/archive`);
  });
}
