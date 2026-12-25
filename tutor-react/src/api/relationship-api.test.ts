import { call, recordRequests } from '../test/api';
import { relationshipApi } from './relationship-api';

describe('relationshipApi', () => {
  it('calls the guardian link and tutor assignment endpoints', async () => {
    const recorded = recordRequests();

    await relationshipApi.listGuardianLinks({ parentId: 'p1' });
    await relationshipApi.createGuardianLink({
      parentId: 'p1',
      studentId: 's1',
    });
    await relationshipApi.deleteGuardianLink('g1');
    await relationshipApi.listTutorAssignments({ studentId: 's1', page: 0 });
    await relationshipApi.createTutorAssignment({
      tutorId: 't1',
      studentId: 's1',
    });
    await relationshipApi.deleteTutorAssignment('a1');

    expect(call(recorded, 0)).toMatchObject({
      path: '/api/guardian-links',
      query: { parentId: 'p1' },
    });
    expect(call(recorded, 1)).toMatchObject({
      method: 'POST',
      body: { parentId: 'p1', studentId: 's1' },
    });
    expect(call(recorded, 2)).toMatchObject({
      method: 'DELETE',
      path: '/api/guardian-links/g1',
    });
    expect(call(recorded, 3)).toMatchObject({
      path: '/api/tutor-assignments',
      query: { studentId: 's1', page: '0' },
    });
    expect(call(recorded, 4)).toMatchObject({
      method: 'POST',
      body: { tutorId: 't1', studentId: 's1' },
    });
    expect(call(recorded, 5)).toMatchObject({
      method: 'DELETE',
      path: '/api/tutor-assignments/a1',
    });
  });
});
