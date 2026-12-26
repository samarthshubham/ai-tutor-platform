import { After, Then, When } from '@badeball/cypress-cucumber-preprocessor';
import { apiRequestAs, createRunPrefix } from '@tutor-web/e2e-support';
import { chooseFrom, fieldLabelled } from './fields';

const science = 'Grade 8 Science';
const waitForPage = 20_000;

let adaptiveCourseId: string | undefined;
let adaptiveLessonId: string | undefined;

function prepareAdaptiveCourse(title: string) {
  const topicName = 'Respiration';
  let studentId: string;
  adaptiveCourseId = adaptiveLessonId = undefined;
  apiRequestAs<{ id: string }>('student1', { method: 'GET', path: '/api/me' })
    .then(({ body }) => {
      studentId = body.id;
      return apiRequestAs<{ id: string }>('teacher1', {
        method: 'POST',
        path: '/api/courses',
        body: { title, subject: 'Science', gradeLevel: 8 },
      });
    })
    .then(({ status, body }) => {
      expect(status).to.eq(201);
      adaptiveCourseId = body.id;
      return apiRequestAs('teacher1', {
        method: 'POST',
        path: `/api/courses/${adaptiveCourseId}/enrollments`,
        body: { studentId },
      });
    })
    .then(({ status }) => {
      expect(status).to.eq(201);
      return apiRequestAs<{ id: string }>('teacher1', {
        method: 'POST',
        path: `/api/courses/${adaptiveCourseId}/topics`,
        body: { name: topicName },
      });
    })
    .then(({ status, body }) => {
      expect(status).to.eq(201);
      return apiRequestAs<{ id: string }>('teacher1', {
        method: 'POST',
        path: `/api/courses/${adaptiveCourseId}/lessons`,
        body: {
          topicId: body.id,
          title: 'Energy from food',
          bodyMarkdown:
            'Respiration releases energy. Aerobic respiration consumes oxygen. Respiration produces carbon dioxide and water.',
        },
      });
    })
    .then(({ status, body }) => {
      expect(status).to.eq(201);
      adaptiveLessonId = body.id;
      return apiRequestAs('teacher1', {
        method: 'POST',
        path: `/api/lessons/${adaptiveLessonId}/submit`,
      });
    })
    .then(({ status }) => {
      expect(status).to.eq(200);
      return apiRequestAs('admin1', {
        method: 'POST',
        path: `/api/lessons/${adaptiveLessonId}/publish`,
      });
    })
    .its('status')
    .should('eq', 200);
  cy.loginAs('teacher1');
  cy.then(() => cy.visit(`/lessons/${adaptiveLessonId}`));
  cy.contains('[aria-label="Staff view"] [role="status"]', 'Indexed', {
    timeout: waitForPage,
  }).should('be.visible');
  cy.loginAs('student1');
}

After({ tags: '@adaptive-progress' }, () => {
  if (adaptiveLessonId) {
    apiRequestAs('teacher1', {
      method: 'POST',
      path: `/api/lessons/${adaptiveLessonId}/archive`,
    });
  }
  if (adaptiveCourseId) {
    apiRequestAs('teacher1', {
      method: 'POST',
      path: `/api/courses/${adaptiveCourseId}/archive`,
    });
  }
});

const studentCard = '[data-testid="student-card"]';
const masteryBars = 'ul[aria-label="Mastery by topic"]';

function selectOption(field: string, value: string) {
  cy.contains('label[id], div[id]', field, { timeout: waitForPage });
  chooseFrom(field, value);
}

When('I open the linked students page', () => {
  cy.visit('/students');
});

Then('only Sam appears on the parent page', () => {
  cy.get(studentCard, { timeout: waitForPage }).should('have.length', 1);
  cy.contains(`${studentCard} a`, 'Sam Student').should('be.visible');
  cy.contains(studentCard, 'Average mastery').should('be.visible');
  cy.contains(studentCard, 'Last practice').should('be.visible');
});

Then('Sam and Sara appear on the tutor page', () => {
  cy.contains(`${studentCard} a`, 'Sam Student', {
    timeout: waitForPage,
  }).should('be.visible');
  cy.contains(`${studentCard} a`, 'Sara Student').should('be.visible');
});

When("I open Sam's progress", () => {
  cy.contains('main a', 'Sam Student', { timeout: waitForPage }).click();
  cy.contains('h1', 'Sam Student', { timeout: waitForPage }).should(
    'be.visible',
  );
  cy.contains('[role="tab"]', science).focus();
  cy.contains('[role="tab"]', science).click();
  cy.contains('[role="tab"]', science).should(
    'have.attr',
    'aria-selected',
    'true',
  );
});

Then("I see Sam's topic mastery and score trend", () => {
  cy.get(masteryBars, { timeout: waitForPage })
    .should('contain.text', 'Photosynthesis')
    .and('contain.text', 'Respiration');
  cy.get(`${masteryBars} [aria-label="Photosynthesis mastery"]`).should(
    'be.visible',
  );
  cy.get('section[aria-label="Score trend"] [role="img"]')
    .should('have.attr', 'aria-label')
    .and('contain', 'Average score');
  cy.contains('summary', 'Show score trend data').click();
  cy.contains('table caption', 'Average score by UTC date').should(
    'be.visible',
  );
  cy.contains('section[aria-label="Recent attempts"] a', 'View results')
    .should('have.attr', 'href')
    .and('match', /\/practice\/[^/]+\/results/);
});

When(
  'I assign an approved question with the title {string}',
  (title: string) => {
    cy.wrap(title).as('assignmentTitle');
    cy.intercept('POST', '**/api/practice-assignments').as(
      'assignProgressPractice',
    );
    cy.contains('button', /^\s*Assign practice\s*$/).click();
    selectOption('Filter by topic', 'Respiration');
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[type="checkbox"]', { timeout: waitForPage })
        .first()
        .check();
      fieldLabelled('Title').type(title);
      fieldLabelled('Title').should('have.value', title);
      cy.contains('button', /^\s*Assign practice\s*$/).click();
    });
    cy.wait('@assignProgressPractice')
      .its('response.statusCode')
      .should('eq', 201);
  },
);

Then("the assignment appears in the student's practice list", () => {
  cy.loginAs('student1');
  cy.visit('/practice');
  cy.get<string>('@assignmentTitle').then((title) => {
    cy.contains('a', title, { timeout: waitForPage })
      .closest('li')
      .should('contain.text', 'Assigned');
  });
});

When('I open my progress page', () => {
  cy.visit('/progress');
  selectOption('Course', science);
});

When('I practise a weak topic', () => {
  cy.intercept('POST', '**/api/practice-sessions').as('weakPractice');
  cy.contains('button', 'Practise this', { timeout: waitForPage })
    .first()
    .click();
});

Then('a session opens on that topic', () => {
  cy.wait('@weakPractice').then(({ request, response }) => {
    expect(request.body.mode).to.eq('SELF');
    expect(request.body.topicId).to.be.a('string');
    expect(response?.statusCode).to.eq(201);
  });
  cy.get('nav[aria-label="Questions"]').should('be.visible');
});

When('I ask the tutor to choose adaptive questions', () => {
  const title = `${createRunPrefix()} Respiration practice`;
  prepareAdaptiveCourse(title);
  cy.intercept('POST', '**/api/practice-sessions').as('createAdaptivePractice');
  cy.visit('/practice');
  cy.contains('button', /^\s*Start practice\s*$/, {
    timeout: waitForPage,
  }).click();
  selectOption('Course', title);
  cy.contains('label', 'Adaptive').click();
  cy.contains('label[id], div[id]', /^\s*Topic\s*$/).should('not.exist');
  fieldLabelled('Number of questions').clear();
  fieldLabelled('Number of questions').type('1');
  cy.contains('button', /^\s*Start\s*$/).click();
});

Then('generated questions are labelled on the writing board', () => {
  cy.wait('@createAdaptivePractice', { responseTimeout: 40_000 }).then(
    ({ request, response }) => {
      expect(request.body).not.to.have.property('topicId');
      expect(request.body.mode).to.eq('ADAPTIVE');
      expect(response?.statusCode).to.eq(201);
      const items = response?.body.items as {
        position: number;
        question: { id: string; aiGenerated: boolean; awaitingReview: boolean };
      }[];
      const generated = items.find(({ question }) => question.awaitingReview);
      if (!generated) throw new Error('Expected an unreviewed question');
      expect(generated.question.aiGenerated).to.eq(true);
      cy.contains(
        'nav[aria-label="Questions"] button',
        new RegExp(`^\\s*Question ${generated?.position}\\b`),
      ).click();
      cy.contains('[data-tone]', 'AI generated, not yet reviewed').should(
        'be.visible',
      );
      apiRequestAs('teacher1', {
        method: 'POST',
        path: `/api/questions/${generated.question.id}/approve`,
      })
        .its('status')
        .should('eq', 200);
      cy.reload();
      cy.get('nav[aria-label="Questions"]').should('be.visible');
      cy.contains('[data-tone]', 'AI generated, not yet reviewed').should(
        'not.exist',
      );
    },
  );
});

When('I open Science class progress', () => {
  cy.visit('/courses');
  cy.contains('a', science, { timeout: waitForPage }).click();
  cy.contains('[role="tab"]', 'Progress').click();
});

Then('I see the class mastery and sortable students', () => {
  cy.contains('caption', 'Mastery by topic', { timeout: waitForPage }).should(
    'be.visible',
  );
  cy.contains('caption', 'Enrolled students').scrollIntoView();
  cy.contains('caption', 'Enrolled students').should('be.visible');
  cy.contains('th button', 'Average mastery').click();
  cy.get('th[aria-sort="descending"]').should(
    'contain.text',
    'Average mastery',
  );
});
