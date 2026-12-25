import { call, recordRequests } from '../test/api';
import { courseApi } from './course-api';

describe('courseApi', () => {
  it('calls the course, topic and enrollment endpoints', async () => {
    const recorded = recordRequests();
    const course = {
      title: 'Science',
      subject: 'Science',
      gradeLevel: 8,
      description: null,
      teacherId: null,
    };

    await courseApi.list(2);
    await courseApi.get('c1');
    await courseApi.create(course);
    await courseApi.addTopic('c1', 'Respiration');
    await courseApi.updateTopic({ id: 't1', name: 'Food chains', position: 2 });
    await courseApi.deleteTopic('t1');
    await courseApi.students('c1');
    await courseApi.searchStudents('c1', 'sa');
    await courseApi.enroll('c1', 's1');
    await courseApi.remove('c1', 's1');

    expect(
      recorded.map((request) => `${request.method} ${request.path}`),
    ).toEqual([
      'GET /api/courses',
      'GET /api/courses/c1',
      'POST /api/courses',
      'POST /api/courses/c1/topics',
      'PUT /api/topics/t1',
      'DELETE /api/topics/t1',
      'GET /api/courses/c1/students',
      'GET /api/courses/c1/student-search',
      'POST /api/courses/c1/enrollments',
      'DELETE /api/courses/c1/enrollments/s1',
    ]);
    expect(call(recorded, 0).query).toEqual({ page: '2' });
    expect(call(recorded, 2).body).toEqual(course);
    expect(call(recorded, 3).body).toEqual({ name: 'Respiration' });
    expect(call(recorded, 4).body).toEqual({
      name: 'Food chains',
      position: 2,
    });
    expect(call(recorded, 7).query).toEqual({ q: 'sa' });
    expect(call(recorded, 8).body).toEqual({ studentId: 's1' });
  });
});
