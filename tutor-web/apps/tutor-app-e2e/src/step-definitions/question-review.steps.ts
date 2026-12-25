import {
  After,
  Given,
  Then,
  When,
} from '@badeball/cypress-cucumber-preprocessor';
import { apiRequestAs, createRunPrefix } from '@tutor-web/e2e-support';
import { fieldLabelled } from './fields';

let courseId: string | undefined;
let lessonId: string | undefined;
let courseTitle: string;
const lessonTitle = 'Plant cells';
const lessonBody =
  'Plant cells have cell walls. Plant cells use chloroplasts to make sugar. Plant cells store water in a vacuole.';

Given(
  'an indexed lesson on plant cells is ready for question generation',
  () => {
    courseId = lessonId = undefined;
    courseTitle = `${createRunPrefix()} Plant science`;
    apiRequestAs<{ id: string }>('teacher1', {
      method: 'POST',
      path: '/api/courses',
      body: { title: courseTitle, subject: 'Science', gradeLevel: 8 },
    })
      .then(({ status, body }) => {
        expect(status).to.equal(201);
        courseId = body.id;
        return apiRequestAs<{ id: string }>('teacher1', {
          method: 'POST',
          path: `/api/courses/${courseId}/topics`,
          body: { name: lessonTitle },
        });
      })
      .then(({ status, body }) => {
        expect(status).to.equal(201);
        return apiRequestAs<{ id: string }>('teacher1', {
          method: 'POST',
          path: `/api/courses/${courseId}/lessons`,
          body: {
            title: lessonTitle,
            topicId: body.id,
            bodyMarkdown: lessonBody,
          },
        });
      })
      .then(({ status, body }) => {
        expect(status).to.equal(201);
        lessonId = body.id;
        return apiRequestAs('teacher1', {
          method: 'POST',
          path: `/api/lessons/${lessonId}/submit`,
        });
      })
      .then(({ status }) => {
        expect(status).to.equal(200);
        return apiRequestAs('admin1', {
          method: 'POST',
          path: `/api/lessons/${lessonId}/publish`,
        });
      })
      .its('status')
      .should('equal', 200);
  },
);

After({ tags: '@question-generation' }, () => {
  if (lessonId) {
    apiRequestAs('teacher1', {
      method: 'POST',
      path: `/api/lessons/${lessonId}/archive`,
    });
  }
  if (courseId) {
    apiRequestAs('teacher1', {
      method: 'POST',
      path: `/api/courses/${courseId}/archive`,
    });
  }
});

function generated() {
  return cy.get(
    'section[aria-label="Generated questions"] [data-testid="question-card"]',
    { timeout: 30_000 },
  );
}

When('I ask for two questions from the indexed lesson', () => {
  cy.visit(`/lessons/${lessonId}`);
  cy.contains('[aria-label="Staff view"] [role="status"]', 'Indexed', {
    timeout: 30_000,
  }).should('contain.text', 'chunk');
  cy.visit('/questions/generate');
  fieldLabelled('Course').select(courseTitle);
  fieldLabelled('Published lesson').select(lessonTitle);
  fieldLabelled('Topic').select(lessonTitle);
  fieldLabelled('Number').clear();
  fieldLabelled('Number').type('2');
  cy.contains('button', /^\s*Start\s*$/)
    .should('be.enabled')
    .click();
});

Then('I see two draft questions from the job', () => {
  generated().should('have.length', 2);
  generated().each((card) => {
    cy.wrap(card).contains('[data-tone]', 'Draft').should('exist');
    cy.wrap(card).contains('[data-tone]', 'AI generated').should('exist');
    cy.wrap(card)
      .contains('a', 'Source lesson')
      .should('have.attr', 'href', `/lessons/${lessonId}`);
  });
});

When('I approve one draft and reject the other', () => {
  generated()
    .first()
    .within(() => {
      cy.contains('button', /^\s*Approve\s*$/).click();
      cy.contains('[data-tone]', 'Approved').should('exist');
    });
  generated()
    .last()
    .within(() => {
      cy.contains('button', /^\s*Reject\s*$/).click();
      fieldLabelled('Rejection reason').type(
        'The options need to be more specific.',
      );
      cy.contains('button', /^\s*Reject question\s*$/).click();
    });
});

Then('the generated questions show the recorded review decisions', () => {
  generated().first().contains('[data-tone]', 'Approved').should('exist');
  generated().last().contains('[data-tone]', 'Rejected').should('exist');
  generated()
    .last()
    .should('contain.text', 'The options need to be more specific.');
});

Then('I can read the question bank without review controls', () => {
  cy.get('[data-testid="question-card"]').should('exist');
  cy.contains('a', 'Generate questions').should('not.exist');
  cy.contains(
    'button',
    /^\s*(New question|Approve|Reject|Edit|Retire)\s*$/,
  ).should('not.exist');
});
