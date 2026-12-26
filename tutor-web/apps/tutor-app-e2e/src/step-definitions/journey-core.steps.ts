import { Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';
import type {
  PracticeSession,
  Question,
  QuestionGenerationJob,
} from './journey-model';
import { fieldLabelled } from './fields';
import {
  boardTimeout,
  button,
  confirmIndexed,
  confirmWrittenGrade,
  createPublishedLesson,
  journey,
  label,
  lessonFacts,
  lessonTitle,
  longAnswer,
  openQuestion,
  openWrittenQuestion,
  photosynthesis,
  request,
  select,
  startCourse,
  startPractice,
  submitWrittenAnswer,
} from './journey-fixture';

const sections = [
  ['Chlorophyll', lessonFacts],
  ['Light', 'The amount of light can affect how fast plants make sugar.'],
  ['Water', 'Roots absorb water and carry it to leaves.'],
  ['Carbon dioxide', 'Air enters a leaf through tiny openings called stomata.'],
  [
    'Chloroplasts',
    'Chloroplasts are where leaf cells make sugar using light energy.',
  ],
  ['Photosynthesis', 'Photosynthesis makes sugar and releases oxygen.'],
  ['Glucose', 'Glucose stores chemical energy for the plant.'],
  ['Starch', 'A leaf can store some of the glucose it makes as starch.'],
  ['Leaf shape', 'A broad leaf can collect light across a large surface.'],
  ['Veins', 'Leaf veins carry water into the leaf and transport sugar away.'],
  [
    'Limiting factors',
    'Temperature and carbon dioxide can limit the rate of photosynthesis.',
  ],
  ['Supplies', 'Photosynthesis needs light, carbon dioxide and water.'],
  ['Products', 'The products are sugar and oxygen.'],
  [
    'Measuring the rate',
    'Count the oxygen bubbles that an aquatic plant releases under light.',
  ],
];
const markdown = sections
  .map(([heading, body]) => `## ${heading}\n\n${body}`)
  .join('\n\n');
const cards =
  'section[aria-label="Generated questions"] [data-testid="question-card"]';
let choiceJobId: string;
let writingJobId: string;

Given('a fresh course for the core journey', () =>
  startCourse('Leaf and Light Lab'),
);

When('Tara writes and submits How plants make food', () => {
  cy.then(() => cy.visit(`/courses/${journey.courseId}`));
  cy.contains('[role="tab"]', 'Lessons').click();
  cy.contains('a', 'New lesson').click();
  label('Lesson title', lessonTitle);
  select('Topic', photosynthesis);
  label('Lesson Markdown', markdown);
  cy.intercept('POST', '/api/courses/*/lessons').as('journeyLesson');
  button('Save draft').click();
  cy.wait('@journeyLesson').then(({ response }) => {
    expect(response?.statusCode).to.eq(201);
    journey.lessonId = response?.body.id;
  });
  button('Submit for review').click();
  cy.contains('[data-tone]', 'In review').should('be.visible');
});

When('Ada publishes the lesson', () => {
  cy.loginAs('admin1');
  cy.visit('/admin/review');
  cy.intercept('POST', '/api/lessons/*/publish').as('journeyPublish');
  cy.then(() => {
    cy.get(`a[href="/lessons/${journey.lessonId}"]`)
      .closest('[data-testid="review-card"]')
      .within(() => button('Publish').click());
  });
  cy.wait('@journeyPublish').then(({ response }) => {
    expect(response?.statusCode).to.eq(200);
    expect(response?.body.id).to.eq(journey.lessonId);
  });
});

Then('the lesson is indexed in 14 chunks', () => {
  cy.loginAs('teacher1');
  confirmIndexed(14);
});

function generate(type: 'MCQ' | 'WRITING', count: number) {
  cy.visit('/questions/generate');
  fieldLabelled('Course').select(journey.title);
  fieldLabelled('Published lesson').select(lessonTitle);
  fieldLabelled('Topic').select(photosynthesis);
  fieldLabelled('Question type').select(type);
  fieldLabelled('Number').clear();
  fieldLabelled('Number').type(String(count));
  const alias = `journey${type}`;
  cy.intercept('POST', '**/api/question-generation-jobs').as(alias);
  button('Start').click();
  cy.wait<unknown, QuestionGenerationJob>(`@${alias}`).then(({ response }) => {
    expect(response?.statusCode).to.eq(202);
    if (!response) throw new Error('Missing generation job response');
    if (type === 'MCQ') choiceJobId = response.body.id;
    else writingJobId = response.body.id;
  });
  cy.get(cards, { timeout: boardTimeout }).should('have.length', count);
}

When('Tara generates five choice and three written questions', () => {
  generate('MCQ', 5);
  generate('WRITING', 3);
});

When(
  'Tara approves six questions, edits one and rejects one with a reason',
  () => {
    cy.then(() => {
      const approve = (id: string) =>
        request('teacher1', 'POST', `/api/questions/${id}/approve`, 200);
      request<{ content: Question[] }>(
        'teacher1',
        'GET',
        `/api/questions?generationJobId=${choiceJobId}`,
        200,
      ).then(({ content }) => {
        expect(content).to.have.length(5);
        for (const item of content.slice(0, 3)) approve(item.id);
        const { id, type, difficulty, options, correctOption } = content[3];
        request<Question>('teacher1', 'PUT', `/api/questions/${id}`, 200, {
          type,
          difficulty,
          options: options ?? [],
          correctOption,
          stem: 'Which conclusion is backed by a leaf observation?',
        })
          .its('stem')
          .should('eq', 'Which conclusion is backed by a leaf observation?');
        request<Question>(
          'teacher1',
          'POST',
          `/api/questions/${content[4].id}/reject`,
          200,
          { reason: 'The wording repeats another question.' },
        )
          .its('rejectReason')
          .should('eq', 'The wording repeats another question.');
      });
      cy.get(cards).each((card) => {
        cy.wrap(card).within(() => button('Approve').click());
        const approved = () =>
          cy.wrap(card).contains('[data-tone]', 'Approved');
        approved().scrollIntoView();
        approved().should('be.visible');
      });
      request<{ content: Question[] }>(
        'teacher1',
        'GET',
        `/api/questions?generationJobId=${writingJobId}`,
        200,
      )
        .its('content')
        .should((items) => {
          expect(items).to.have.length(3);
          expect(items.every(({ status }) => status === 'APPROVED')).to.eq(
            true,
          );
        });
    });
  },
);

When('Sam starts Photosynthesis practice', () => {
  startPractice('SELF', 7);
  openWrittenQuestion();
});

Then("Sam's written draft is restored after a reload", () => {
  fieldLabelled('Your answer').type(longAnswer, { delay: 0 });
  cy.contains('[aria-live="polite"]', 'Saved', {
    timeout: boardTimeout,
  }).should('be.visible');
  cy.reload();
  cy.then(() => openQuestion(journey.writtenPosition));
  fieldLabelled('Your answer').should('have.value', longAnswer);
});

When('Sam submits the written answer', submitWrittenAnswer);

Then('the board shows the written grade and rubric without reloading', () => {
  confirmWrittenGrade(100);
  cy.get('section[aria-label="Grade"]').should(
    'contain.text',
    'Oxygen is released by photosynthesis.',
  );
});

Then('a choice answer is graded immediately', () => {
  cy.then(() => {
    const item = journey.session?.items.find(
      ({ question }) => question.type === 'MCQ',
    );
    if (!item)
      throw new Error('The journey practice set needs a choice question');
    openQuestion(item.position);
  });
  cy.get('fieldset input[type="radio"]').last().check();
  cy.intercept('POST', '**/api/attempts/*/submit').as('journeyChoice');
  button('Submit answer').click();
  cy.wait('@journeyChoice').its('response.body.status').should('eq', 'GRADED');
  cy.contains('[data-testid="choice-result"] strong', 'Incorrect').should(
    'be.visible',
  );
});

Then('Photosynthesis mastery is Developing', () => {
  cy.visit('/progress');
  select('Course', journey.title);
  cy.contains('ul[aria-label="Mastery by topic"] li', photosynthesis, {
    timeout: boardTimeout,
  }).should('contain.text', 'Developing');
});

Then('adaptive practice contains mostly Respiration questions', () => {
  cy.then(() => {
    createPublishedLesson(
      'Energy from food',
      journey.respirationId,
      'Respiration releases energy stored in glucose. Aerobic respiration uses oxygen.',
    );
    for (const stem of [
      'Which gas is used in aerobic respiration?',
      'Which sugar supplies energy to a cell?',
      'Which process releases energy from glucose?',
    ]) {
      request('teacher1', 'POST', '/api/questions', 201, {
        courseId: journey.courseId,
        topicId: journey.respirationId,
        type: 'MCQ',
        difficulty: 1,
        stem,
        options: ['Oxygen', 'Nitrogen', 'Helium', 'Neon'],
        correctOption: 0,
      });
    }
  });
  startPractice('ADAPTIVE', 4);
  cy.then(() => {
    const items: PracticeSession['items'] = journey.session?.items ?? [];
    expect(items).to.have.length(4);
    expect(
      items.filter(
        ({ question }) => question.topicId === journey.respirationId,
      ),
    ).to.have.length(3);
  });
});
