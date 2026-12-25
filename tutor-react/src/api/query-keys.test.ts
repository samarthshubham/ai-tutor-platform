import { queryKeys } from './query-keys';

describe('queryKeys', () => {
  it('nests keys so a parent invalidation reaches its children', () => {
    expect(queryKeys.course('c1')).toEqual(['courses', 'c1']);
    expect(queryKeys.lessons('c1', 0).slice(0, 2)).toEqual(
      queryKeys.course('c1'),
    );
    expect(queryKeys.courseProgress('c1').slice(0, 2)).toEqual(
      queryKeys.course('c1'),
    );
    expect(queryKeys.myStudents.slice(0, 1)).toEqual(queryKeys.me);
    expect(queryKeys.unreadCount[0]).toBe('notifications');
    expect(queryKeys.conversationHistory('k1').slice(0, 2)).toEqual(
      queryKeys.conversations,
    );
  });

  it('keeps filters in the key so each filter set caches apart', () => {
    expect(queryKeys.questions({ status: 'DRAFT' })).not.toEqual(
      queryKeys.questions({ status: 'APPROVED' }),
    );
    expect(queryKeys.users({ role: 'STUDENT' })).toEqual([
      'users',
      { role: 'STUDENT' },
    ]);
  });

  it('gives every resource its own key', () => {
    const keys = [
      queryKeys.health,
      queryKeys.me,
      queryKeys.myStudents,
      queryKeys.users({}),
      queryKeys.courses(0),
      queryKeys.course('c1'),
      queryKeys.courseStudents('c1'),
      queryKeys.lessons('c1', 0),
      queryKeys.reviewQueue(0),
      queryKeys.lesson('l1'),
      queryKeys.indexStatus('l1'),
      queryKeys.questions({}),
      queryKeys.generationJob('j1'),
      queryKeys.practiceSessions({}),
      queryKeys.practiceSession('p1'),
      queryKeys.mastery('s1', 'c1'),
      queryKeys.studentProgress('s1', 'c1'),
      queryKeys.courseProgress('c1'),
      queryKeys.conversations,
      queryKeys.conversationHistory('k1'),
      queryKeys.aiUsage({}),
      queryKeys.aiCalls({}),
      queryKeys.notifications({}),
      queryKeys.unreadCount,
      queryKeys.notificationPreferences,
    ];

    expect(new Set(keys.map((key) => JSON.stringify(key))).size).toBe(
      keys.length,
    );
  });
});
