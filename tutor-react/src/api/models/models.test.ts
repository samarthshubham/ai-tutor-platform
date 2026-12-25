import {
  AI_FEATURE_LABELS,
  AI_FEATURES,
  AI_OUTCOME_LABELS,
  AI_OUTCOMES,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  roleLabel,
  ROLES,
} from '.';

describe('models', () => {
  it('labels each role in title case', () => {
    expect(ROLES.map(roleLabel)).toEqual([
      'Admin',
      'Teacher',
      'Tutor',
      'Student',
      'Parent',
    ]);
  });

  it('has a label for every AI feature and outcome', () => {
    expect(Object.keys(AI_FEATURE_LABELS)).toEqual([...AI_FEATURES]);
    expect(Object.keys(AI_OUTCOME_LABELS)).toEqual([...AI_OUTCOMES]);
    expect(AI_FEATURE_LABELS.CHAT_GUARD).toBe('Answer guard');
  });

  it('lists the question types and statuses the API accepts', () => {
    expect(QUESTION_TYPES).toEqual(['MCQ', 'SHORT', 'WRITING']);
    expect(QUESTION_STATUSES).toEqual([
      'DRAFT',
      'APPROVED',
      'REJECTED',
      'RETIRED',
    ]);
  });
});
