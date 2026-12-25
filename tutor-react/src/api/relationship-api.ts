import { apiDelete, apiGet, apiPost } from './http';
import type {
  GuardianLink,
  GuardianLinkQuery,
  GuardianLinkRequest,
  Page,
  TutorAssignment,
  TutorAssignmentQuery,
  TutorAssignmentRequest,
} from './models';

export const relationshipApi = {
  listGuardianLinks: (query: GuardianLinkQuery) =>
    apiGet<Page<GuardianLink>>('/api/guardian-links', { query: { ...query } }),
  createGuardianLink: (request: GuardianLinkRequest) =>
    apiPost<GuardianLink>('/api/guardian-links', request),
  deleteGuardianLink: (id: string) => apiDelete(`/api/guardian-links/${id}`),
  listTutorAssignments: (query: TutorAssignmentQuery) =>
    apiGet<Page<TutorAssignment>>('/api/tutor-assignments', {
      query: { ...query },
    }),
  createTutorAssignment: (request: TutorAssignmentRequest) =>
    apiPost<TutorAssignment>('/api/tutor-assignments', request),
  deleteTutorAssignment: (id: string) =>
    apiDelete(`/api/tutor-assignments/${id}`),
};
