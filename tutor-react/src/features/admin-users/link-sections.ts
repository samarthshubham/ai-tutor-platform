import type { Role, User } from '../../api/models';
import { relationshipApi } from '../../api/relationship-api';

export const CANDIDATE_PAGE_SIZE = 100;
export const RELATIONSHIPS_PREFIX = ['relationships'] as const;

export interface LinkRow {
  linkId: string;
  counterpartId: string;
}

export interface LinkSection {
  key: string;
  title: string;
  addLabel: string;
  candidateRole: Role;
  list: () => Promise<LinkRow[]>;
  create: (counterpartId: string) => Promise<unknown>;
  remove: (linkId: string) => Promise<unknown>;
}

export function linkSectionsFor(user: User): LinkSection[] {
  const size = CANDIDATE_PAGE_SIZE;
  const guardiansOfStudent: LinkSection = {
    key: 'guardians',
    title: 'Parents and guardians',
    addLabel: 'Add parent',
    candidateRole: 'PARENT',
    list: async () =>
      (
        await relationshipApi.listGuardianLinks({ studentId: user.id, size })
      ).content.map((link) => ({
        linkId: link.id,
        counterpartId: link.parentId,
      })),
    create: (parentId) =>
      relationshipApi.createGuardianLink({ parentId, studentId: user.id }),
    remove: (id) => relationshipApi.deleteGuardianLink(id),
  };
  const tutorsOfStudent: LinkSection = {
    key: 'tutors',
    title: 'Tutors',
    addLabel: 'Add tutor',
    candidateRole: 'TUTOR',
    list: async () =>
      (
        await relationshipApi.listTutorAssignments({ studentId: user.id, size })
      ).content.map((assignment) => ({
        linkId: assignment.id,
        counterpartId: assignment.tutorId,
      })),
    create: (tutorId) =>
      relationshipApi.createTutorAssignment({ tutorId, studentId: user.id }),
    remove: (id) => relationshipApi.deleteTutorAssignment(id),
  };
  const childrenOfParent: LinkSection = {
    key: 'children',
    title: 'Children',
    addLabel: 'Add child',
    candidateRole: 'STUDENT',
    list: async () =>
      (
        await relationshipApi.listGuardianLinks({ parentId: user.id, size })
      ).content.map((link) => ({
        linkId: link.id,
        counterpartId: link.studentId,
      })),
    create: (studentId) =>
      relationshipApi.createGuardianLink({ parentId: user.id, studentId }),
    remove: (id) => relationshipApi.deleteGuardianLink(id),
  };
  const studentsOfTutor: LinkSection = {
    key: 'students',
    title: 'Assigned students',
    addLabel: 'Add student',
    candidateRole: 'STUDENT',
    list: async () =>
      (
        await relationshipApi.listTutorAssignments({ tutorId: user.id, size })
      ).content.map((assignment) => ({
        linkId: assignment.id,
        counterpartId: assignment.studentId,
      })),
    create: (studentId) =>
      relationshipApi.createTutorAssignment({ tutorId: user.id, studentId }),
    remove: (id) => relationshipApi.deleteTutorAssignment(id),
  };
  switch (user.role) {
    case 'STUDENT':
      return [guardiansOfStudent, tutorsOfStudent];
    case 'PARENT':
      return [childrenOfParent];
    case 'TUTOR':
      return [studentsOfTutor];
    default:
      return [];
  }
}

function linkCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return count ? `${count} ${count === 1 ? singular : plural}` : '';
}

export async function linkSummary(user: User): Promise<string> {
  const size = 1;
  if (user.role === 'PARENT') {
    const { totalElements } = await relationshipApi.listGuardianLinks({
      parentId: user.id,
      size,
    });
    return linkCount(totalElements, 'child', 'children') || 'No links';
  }
  if (user.role === 'TUTOR') {
    const { totalElements } = await relationshipApi.listTutorAssignments({
      tutorId: user.id,
      size,
    });
    return linkCount(totalElements, 'student') || 'No links';
  }
  const [guardians, tutors] = await Promise.all([
    relationshipApi.listGuardianLinks({ studentId: user.id, size }),
    relationshipApi.listTutorAssignments({ studentId: user.id, size }),
  ]);
  return (
    [
      linkCount(guardians.totalElements, 'guardian'),
      linkCount(tutors.totalElements, 'tutor'),
    ]
      .filter(Boolean)
      .join(' · ') || 'No links'
  );
}
