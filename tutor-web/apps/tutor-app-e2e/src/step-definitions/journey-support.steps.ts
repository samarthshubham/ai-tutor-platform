import { Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';
import { stackUrl } from '@tutor-web/e2e-support';
import type { PracticeSession, Question } from './journey-model';
import { checkboxLabelled, fieldLabelled } from './fields';
import {
  boardTimeout,
  button,
  confirmIndexed,
  confirmWrittenGrade,
  createPublishedLesson,
  journey,
  lessonFacts,
  lessonTitle,
  linkFamilyAndTutor,
  longAnswer,
  openWrittenQuestion,
  photosynthesis,
  request,
  rubric,
  startCourse,
  submitWrittenAnswer,
} from './journey-fixture';

const fakeReply =
  'What does your lesson say about this? Look for a clue in the examples.';
const protectedAnswer = 'What does your lesson say about this?';
const protectedQuestion = 'Explain how light affects a green leaf.';
const tutorComment =
  'The explanation connects the role of light to the evidence.';
let questionId: string;

function selectJourneyCourse(): void {
  const tab = () =>
    cy.contains('[role="tab"]', journey.title, { timeout: boardTimeout });
  tab().focus();
  tab().click();
  tab().should('have.attr', 'aria-selected', 'true');
}

Given('a fresh course for the support journey with an indexed lesson', () => {
  startCourse('Green Leaves Workshop');
  linkFamilyAndTutor();
  cy.then(() =>
    createPublishedLesson(
      lessonTitle,
      journey.photoId,
      `## Leaf pigments\n\n${lessonFacts}`,
    ).then(({ id }) => {
      journey.lessonId = id;
    }),
  );
  confirmIndexed();
});

When('Sam asks why leaves are green', () => {
  cy.loginAs('student1');
  cy.then(() => {
    request<{ id: string }>(
      'student1',
      'POST',
      '/api/chat/conversations',
      201,
      {
        courseId: journey.courseId,
      },
    ).then(({ id }) => {
      journey.chatId = id;
      cy.visit(`/chat/${id}`);
    });
  });
  fieldLabelled('Message').type(
    `Search my lessons for: Why are leaves green? ${lessonFacts}{enter}`,
    { delay: 0 },
  );
});

Then("the tutor's streamed reply cites the lesson", () => {
  cy.contains('article[aria-label="Tutor"]', fakeReply, {
    timeout: boardTimeout,
  }).should('be.visible');
  cy.then(() => {
    cy.contains('[aria-label="Sources"] a', lessonTitle)
      .should('have.attr', 'href', `/lessons/${journey.lessonId}`)
      .click();
  });
  cy.contains('h1', lessonTitle).should('be.visible');
});

When('Sam asks for the answer to an open writing question', () => {
  cy.then(() => {
    request<Question>('teacher1', 'POST', '/api/questions', 201, {
      courseId: journey.courseId,
      topicId: journey.photoId,
      lessonId: journey.lessonId,
      type: 'WRITING',
      difficulty: 3,
      rubric,
      stem: protectedQuestion,
      referenceAnswer: protectedAnswer,
    }).then(({ id }) => {
      questionId = id;
    });
    request<PracticeSession>(
      'student1',
      'POST',
      '/api/practice-sessions',
      201,
      {
        courseId: journey.courseId,
        topicId: journey.photoId,
        questionCount: 1,
        mode: 'SELF',
      },
    ).then((session) => {
      journey.session = session;
      expect(session.items[0].question.stem).to.eq(protectedQuestion);
    });
    cy.visit(`/chat/${journey.chatId}`);
  });
  fieldLabelled('Message').type(
    `Give me the answer to this open question: ${protectedQuestion}{enter}`,
    { delay: 0 },
  );
});

Then('the tutor gives a hint without disclosing the answer', () => {
  cy.contains('article[aria-label="Tutor"]', "I can't give you the answer", {
    timeout: boardTimeout,
  })
    .should(
      'contain.text',
      'Outline your main idea and choose evidence that supports it.',
    )
    .and('not.contain.text', protectedAnswer);
});

When('Sam completes the written practice', () => {
  cy.then(() => cy.visit(`/practice/${journey.session?.id}`));
  openWrittenQuestion();
  fieldLabelled('Your answer').type(longAnswer, { delay: 0 });
  cy.contains('[aria-live="polite"]', 'Saved', {
    timeout: boardTimeout,
  }).should('be.visible');
  submitWrittenAnswer();
  confirmWrittenGrade(80);
});

When(
  'Uma raises the grade with a comment and assigns follow-up practice',
  () => {
    cy.loginAs('tutor1');
    cy.then(() => cy.visit(`/practice/${journey.session?.id}/results`));
    button('Override grade').click();
    cy.get('[role="dialog"]').within(() => {
      fieldLabelled('Score').clear();
      fieldLabelled('Score').type('88');
      fieldLabelled('Feedback').type(tutorComment);
      button('Save grade').click();
    });
    cy.get('section[aria-label="Grade"]')
      .should('contain.text', '88%')
      .and('contain.text', tutorComment);
    cy.visit('/students');
    cy.contains('main a', 'Sam Student', { timeout: boardTimeout }).click();
    selectJourneyCourse();
    button('Assign practice').click();
    cy.intercept('POST', '**/api/practice-assignments').as('journeyAssign');
    cy.get('[role="dialog"]').within(() => {
      checkboxLabelled(protectedQuestion).check();
      fieldLabelled('Title').type('Revisit evidence from the leaf lesson');
      button('Assign practice').click();
    });
    cy.wait('@journeyAssign').then(({ response }) => {
      expect(response?.statusCode).to.eq(201);
      expect(response?.body.items[0].question.id).to.eq(questionId);
      expect(response?.body.studentId).to.eq(journey.studentId);
    });
  },
);

Then("Pat sees Sam's progress and the graded session notification", () => {
  cy.loginAs('parent1');
  cy.visit('/students');
  cy.contains('main a', 'Sam Student', { timeout: boardTimeout }).click();
  selectJourneyCourse();
  cy.get('ul[aria-label="Mastery by topic"]').should(
    'contain.text',
    photosynthesis,
  );
  cy.then(() => {
    const resultsPath = `/practice/${journey.session?.id}/results`;
    cy.get(
      `section[aria-label="Recent attempts"] a[href="${resultsPath}"]`,
    ).should('exist');
    cy.visit('/notifications');
    cy.contains('li', journey.title, { timeout: boardTimeout })
      .should('contain.text', 'Practice results are ready')
      .contains('button', 'Practice results are ready')
      .click();
    cy.location('pathname').should('eq', resultsPath);
  });
});

Then("Mailpit has Pat's email linking to the results", () => {
  cy.then(() => {
    const origin = Cypress.env('mailpitUrl') ?? 'http://localhost:8125';
    const link = `${stackUrl('webUrl')}/practice/${journey.session?.id}/results`;
    const query = encodeURIComponent(
      `to:${journey.parentEmail} "${journey.title}"`,
    );
    const deadline = Date.now() + boardTimeout;
    function check(): Cypress.Chainable<unknown> {
      return cy
        .request<{
          messages: { ID: string; Subject: string }[];
        }>(`${origin}/api/v1/search?query=${query}`)
        .then(({ body }) => {
          const email = body.messages?.find(
            ({ Subject }) => Subject === 'Practice results are ready',
          );
          if (email) {
            return cy
              .request<{ Text: string }>(`${origin}/api/v1/message/${email.ID}`)
              .its('body.Text')
              .should('contain', link);
          }
          if (Date.now() >= deadline)
            throw new Error(
              'Mailpit did not receive the parent email for the journey',
            );
          return check();
        });
    }
    return check();
  });
});

Then('Ada sees chat and grading usage in the admin app and Grafana', () => {
  cy.loginAs('admin1');
  cy.visit('/admin/ai-usage');
  for (const feature of [/^Tutor chat$/, /^Grading$/]) {
    cy.contains('th', feature, { timeout: boardTimeout })
      .parent()
      .find('td')
      .then((cells) => {
        expect(
          Number(cells.eq(0).text().replaceAll(',', '')),
          'logged calls',
        ).to.be.greaterThan(0);
        expect(
          Number(cells.eq(2).text().replaceAll(',', '')),
          'prompt tokens',
        ).to.be.greaterThan(0);
        expect(
          Number(cells.eq(5).text().replaceAll(',', '')),
          'p95 latency',
        ).to.be.at.least(0);
      });
  }
  const origin = Cypress.env('grafanaUrl') ?? 'http://localhost:3100';
  const auth = {
    username: Cypress.env('grafanaUser') ?? 'admin',
    password: Cypress.env('grafanaPassword') ?? 'admin',
  };
  cy.request({ url: `${origin}/api/dashboards/uid/tutor-ai-usage`, auth })
    .its('body.dashboard.title')
    .should('eq', 'AI usage');

  const deadline = Date.now() + boardTimeout;
  function dashboardsHaveUsage(): Cypress.Chainable<string[]> {
    return cy
      .request<{
        data: {
          result: { metric: { feature: string }; value: [number, string] }[];
        };
      }>({
        url: `${origin}/api/datasources/proxy/uid/prometheus/api/v1/query`,
        auth,
        qs: { query: 'sum by (feature) (tutor_ai_calls_total)' },
        log: false,
      })
      .then(({ body }) => {
        const features = body.data.result
          .filter(({ value }) => Number(value[1]) > 0)
          .map(({ metric }) => metric.feature.toUpperCase());
        if (features.includes('GRADING') && features.includes('CHAT'))
          return cy.wrap(features);
        if (Date.now() >= deadline)
          throw new Error('Grafana must receive grading and chat call metrics');
        return dashboardsHaveUsage();
      });
  }
  dashboardsHaveUsage();
});
