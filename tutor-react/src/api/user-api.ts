import { apiGet } from './http';
import type { Page, User, UserQuery, UserSummary } from './models';

export const userApi = {
  me: () => apiGet<User>('/api/me'),
  myStudents: () => apiGet<UserSummary[]>('/api/me/students'),
  list: (query: UserQuery = {}) =>
    apiGet<Page<User>>('/api/users', { query: { ...query } }),
};
