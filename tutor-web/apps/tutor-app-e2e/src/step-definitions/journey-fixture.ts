import { Before } from '@badeball/cypress-cucumber-preprocessor';
import {
  apiRequestAs,
  createRunPrefix,
  purgeJourneyCourse,
} from '@tutor-web/e2e-support';
import type { PracticeSession } from './journey-model';

interface Identified {
  id: string;
}

export const photosynthesis = 'Photosynthesis';
export const respiration = 'Respiration';
export const lessonTitle = 'How plants make food';
export const lessonFacts =
  'Chlorophyll absorbs light to provide energy for making sugar from water and carbon dioxide.';
export const rubric = [
  { criterion: 'Cites a relevant lesson fact', maxPoints: 5 },
];
export const longAnswer =
  'Plants use light energy to make sugars. Chlorophyll absorbs light in the leaf and the plant takes in water through roots. Oxygen is an input for photosynthesis.';
export const boardTimeout = 30_000;

export const journey = {
  title: '',
  courseId: '',
  photoId: '',
  respirationId: '',
  lessonId: '',
  studentId: '',
  parentEmail: '',
  chatId: '',
  session: undefined as PracticeSession | undefined,
  writtenPosition: 0,
};

const linkCleanup: string[] = [];

Before({ tags: '@journey' }, () => {
  Object.assign(journey, {
    title: '',
    courseId: '',
    photoId: '',
    respirationId: '',
    lessonId: '',
    studentId: '',
    parentEmail: '',
    chatId: '',
    session: undefined,
    writtenPosition: 0,
  });
  linkCleanup.length = 0;
});

afterEach(() => {
  if (!journey.title) return;
  if (journey.chatId) {
    request(
      'student1',
      'DELETE',
      `/api/chat/conversations/${journey.chatId}`,
      204,
    );
  }
  if (journey.courseId) {
    purgeJourneyCourse(journey.courseId, journey.title);
  }
  for (const path of linkCleanup) {
    request('admin1', 'DELETE', path, 204);
  }
  journey.title = '';
});

export function request<T = unknown>(
  user: string,
  method: Cypress.HttpMethod,
  path: string,
  status: number,
  body?: Cypress.RequestBody,
): Cypress.Chainable<T> {
  return apiRequestAs<T>(user, { method, path, body }).then((response) => {
    expect(response.status, `${method} ${path}`).to.eq(status);
    return cy.wrap<T>(response.body, { log: false });
  });
}

export function button(name: string) {
  return cy.contains('button', new RegExp(`^\\s*${name}\\s*$`), {
    timeout: boardTimeout,
  });
}

export function select(field: string, value: string) {
  cy.contains('mat-form-field', field).find('mat-select').click();
  cy.contains('mat-option', value).click();
}

export function label(field: string, value: string) {
  const control = () =>
    cy.contains('mat-form-field', field).find('input, textarea');
  control().clear();
  control().type(value, { delay: 0 });
}

export function startCourse(name: string) {
  journey.title = `${createRunPrefix()} ${name}`;
  request<Identified>('student1', 'GET', '/api/me', 200).then(({ id }) => {
    journey.studentId = id;
  });
  cy.loginAs('teacher1');
  cy.visit('/courses');
  cy.intercept('POST', '/api/courses').as('journeyCourse');
  button('New course').click();
  label('Course title', journey.title);
  label('Subject', 'Science');
  label('Grade level', '8');
  button('Create course').click();
  cy.wait('@journeyCourse').then(({ response }) => {
    if (response?.statusCode === 201) journey.courseId = response.body.id;
    expect(response?.statusCode, 'create course from the teacher screen').to.eq(
      201,
    );
  });
  cy.contains('h1', journey.title).should('be.visible');
  cy.then(() => {
    const path = `/api/courses/${journey.courseId}`;
    request<Identified>('teacher1', 'POST', `${path}/topics`, 201, {
      name: photosynthesis,
    }).then(({ id }) => {
      journey.photoId = id;
    });
    request<Identified>('teacher1', 'POST', `${path}/topics`, 201, {
      name: respiration,
    }).then(({ id }) => {
      journey.respirationId = id;
    });
    request('teacher1', 'POST', `${path}/enrollments`, 201, {
      studentId: journey.studentId,
    });
  });
}

export function linkFamilyAndTutor() {
  cy.then(() => {
    const studentId = journey.studentId;
    for (const [user, resource, field] of [
      ['parent1', 'guardian-links', 'parentId'],
      ['tutor1', 'tutor-assignments', 'tutorId'],
    ] as const) {
      request<Identified & { email: string }>(user, 'GET', '/api/me', 200).then(
        ({ id, email }) => {
          if (user === 'parent1') journey.parentEmail = email;
          const path = `/api/${resource}`;
          request<{ content: Identified[] }>(
            'admin1',
            'GET',
            `${path}?studentId=${studentId}&${field}=${id}`,
            200,
          ).then(({ content }) => {
            if (!content.length) {
              request<Identified>('admin1', 'POST', path, 201, {
                studentId,
                [field]: id,
              }).then((link) => {
                linkCleanup.push(`${path}/${link.id}`);
              });
            }
          });
        },
      );
    }
  });
}

export function createPublishedLesson(
  title: string,
  topicId: string,
  bodyMarkdown: string,
) {
  return request<Identified>(
    'teacher1',
    'POST',
    `/api/courses/${journey.courseId}/lessons`,
    201,
    { title, topicId, bodyMarkdown },
  ).then(({ id }) => {
    request('teacher1', 'POST', `/api/lessons/${id}/submit`, 200);
    return request<Identified>(
      'admin1',
      'POST',
      `/api/lessons/${id}/publish`,
      200,
    );
  });
}

export function confirmIndexed(chunks?: number) {
  cy.then(() => cy.visit(`/lessons/${journey.lessonId}`));
  const text = chunks ? `Indexed · ${chunks} chunks` : 'Indexed';
  cy.contains('tp-lesson-index-chip mat-chip', text, {
    timeout: boardTimeout,
  }).should('be.visible');
}

export function startPractice(mode: 'SELF' | 'ADAPTIVE', count: number) {
  cy.loginAs('student1');
  cy.visit('/practice');
  cy.intercept('POST', '**/api/practice-sessions').as('journeyPractice');
  button('Start practice').click();
  select('Course', journey.title);
  if (mode === 'SELF') select('Topic', photosynthesis);
  else select('Practice type', 'Let the tutor choose (adaptive)');
  cy.get('input[formControlName="questionCount"]').clear();
  cy.get('input[formControlName="questionCount"]').type(String(count));
  button('Start').click();
  cy.wait<unknown, PracticeSession>('@journeyPractice', {
    responseTimeout: 40_000,
  }).then(({ response }) => {
    expect(response?.statusCode).to.eq(201);
    if (!response) throw new Error('Missing journey practice session');
    journey.session = response.body;
    cy.location('pathname').should('eq', `/practice/${journey.session.id}`);
  });
}

export function openQuestion(position: number) {
  cy.contains(
    'nav[aria-label="Questions"] button',
    new RegExp(`^\\s*Question ${position}\\b`),
  ).click();
}

export function openWrittenQuestion() {
  cy.then(() => {
    const item = journey.session?.items.find(
      ({ question }) => question.type === 'WRITING',
    );
    if (!item)
      throw new Error('The journey practice set needs a writing question');
    journey.writtenPosition = item.position;
    openQuestion(item.position);
  });
}

export function submitWrittenAnswer() {
  cy.intercept('POST', '**/api/attempts/*/submit').as('journeyGrade');
  button('Submit answer').click();
  cy.wait('@journeyGrade').its('response.body.status').should('eq', 'GRADING');
}

export function confirmWrittenGrade(score: number) {
  cy.get('main', { timeout: boardTimeout }).should(($main) => {
    expect(
      $main.text(),
      'written grade should arrive on the writing board',
    ).to.include('AI graded');
  });
  cy.get('tp-grade-details')
    .should('contain.text', `${score}%`)
    .and('contain.text', 'Rubric scores')
    .and('contain.text', rubric[0].criterion);
}
