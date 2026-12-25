import { call, recordRequests } from '../test/api';
import { userApi } from './user-api';

describe('userApi', () => {
  it('calls the user endpoints', async () => {
    const recorded = recordRequests();

    await userApi.me();
    await userApi.myStudents();
    await userApi.list({ role: 'STUDENT', q: 'sam', page: 1 });
    await userApi.list();

    expect(call(recorded, 0)).toMatchObject({ method: 'GET', path: '/api/me' });
    expect(call(recorded, 1)).toMatchObject({ path: '/api/me/students' });
    expect(call(recorded, 2)).toMatchObject({
      path: '/api/users',
      query: { role: 'STUDENT', q: 'sam', page: '1' },
    });
    expect(call(recorded, 3).query).toEqual({});
  });
});
