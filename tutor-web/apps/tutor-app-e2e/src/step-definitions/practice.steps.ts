import { Then, When } from '@badeball/cypress-cucumber-preprocessor';
interface PracticeItem {
  position: number;
  question: { type: string };
}

interface PracticeSession {
  id: string;
  items: PracticeItem[];
}

const timeout = 20_000;
const selectedAnswer = () =>
  cy.get<HTMLTextAreaElement>('textarea[aria-invalid], textarea[matinput]');
const resultArticle = (position: number) =>
  cy.get(`article[aria-label="Question ${position}"]`);
const startButton = (name: string) =>
  cy.contains('button', new RegExp(`^\\s*${name}\\s*$`), { timeout });
let session: PracticeSession;
let written: PracticeItem;
let answer: string;
let acceptSaves: boolean;

function openQuestion(position: number) {
  cy.contains(
    'nav[aria-label="Questions"] button',
    new RegExp(`^\\s*Question ${position}\\b`),
  ).click();
}

When('I start a Photosynthesis practice session', () => {
  cy.intercept('POST', '**/api/practice-sessions').as('startPractice');
  cy.visit('/practice');
  startButton('Start practice').click();
  cy.contains('mat-form-field', 'Course').find('mat-select').click();
  cy.contains('mat-option', 'Grade 8 Science').click();
  cy.contains('mat-form-field', 'Topic').find('mat-select').click();
  cy.contains('mat-option', 'Photosynthesis').click();
  cy.get('input[type="number"]').clear();
  cy.get('input[type="number"]').type('4');
  startButton('Start').click();
  cy.wait<unknown, PracticeSession>('@startPractice').then(({ response }) => {
    expect(response?.statusCode).to.eq(201);
    if (!response) throw new Error('Expected the practice session');
    session = response.body;
    cy.location('pathname').should('eq', `/practice/${session.id}`);
  });
});

When('I open a written practice question', () => {
  cy.then(() => {
    const candidate = session.items.find(
      ({ question }) => question.type === 'SHORT',
    );
    if (!candidate)
      throw new Error('Expected a short answer in the practice set');
    written = candidate;
    openQuestion(written.position);
  });
});

Then('the writing board hides the answer key and announces saved work', () => {
  cy.contains('Reference answer').should('not.exist');
  cy.contains('Describes diffusion into the leaf').should('not.exist');
  cy.get('[aria-live="polite"]').should('contain.text', '0 words');
  cy.get('h2[tabindex="-1"]').should('have.focus');
  cy.press(Cypress.Keyboard.Keys.TAB);
  selectedAnswer().should('have.focus');
});

When('I write {string}', (text: string) => {
  answer = text;
  selectedAnswer().type(text);
});

Then('my draft is saved and restored after a reload', () => {
  cy.contains('[aria-live="polite"]', 'Saved', { timeout }).should(
    'be.visible',
  );
  cy.reload();
  cy.then(() => openQuestion(written.position));
  selectedAnswer().should('have.value', answer);
});

When('I submit the practice answer', () => {
  cy.intercept('POST', '**/api/attempts/*/submit').as('submitWriting');
  startButton('Submit answer').click();
  cy.wait('@submitWriting').its('response.body.status').should('eq', 'GRADING');
});

Then('the written grade and feedback appear without reloading', () => {
  cy.contains('tp-grade-details', 'AI graded', { timeout }).should(
    'be.visible',
  );
  cy.contains('tp-grade-details caption', 'Rubric scores').should('be.visible');
  cy.get('tp-grade-details tp-markdown').should('not.be.empty');
  cy.contains('p', answer).should('be.visible');
});

When('I answer a multiple choice question', () => {
  cy.then(() => {
    const choice = session.items.find(
      ({ question }) => question.type === 'MCQ',
    );
    if (!choice)
      throw new Error('Expected multiple choice in the practice set');
    openQuestion(choice.position);
  });
  cy.get('fieldset input[type="radio"]').first().check();
  startButton('Submit answer').click();
});

Then('the board immediately tells me whether the choice was correct', () => {
  cy.contains('tp-choice-result strong', /^(Correct|Incorrect)$/).should(
    'be.visible',
  );
  cy.contains('tp-choice-result p', 'Correct option:').should('be.visible');
});

When('the tutor overrides the written grade', () => {
  cy.loginAs('tutor1');
  cy.then(() => {
    cy.visit(`/practice/${session.id}/results`);
    resultArticle(written.position).within(() => {
      cy.contains('h3', 'Reference answer').scrollIntoView();
      cy.contains('h3', 'Reference answer').should('be.visible');
      startButton('Override grade').click();
    });
  });
  cy.get('mat-dialog-container').within(() => {
    cy.get('input[type="number"]').clear();
    cy.get('input[type="number"]').type('84');
    cy.get('textarea').type(
      'The explanation clearly connects pores and diffusion.',
    );
    startButton('Save grade').click();
  });
  cy.then(() =>
    resultArticle(written.position).should(
      'contain.text',
      'Graded by Uma Tutor',
    ),
  );
});

Then("the student sees the tutor's name and updated score", () => {
  cy.loginAs('student1');
  cy.then(() => {
    cy.visit(`/practice/${session.id}/results`);
    resultArticle(written.position)
      .should('contain.text', '84%')
      .and('contain.text', 'Graded by Uma Tutor');
    cy.contains('Reference answer').should('not.exist');
  });
});

When('draft saving is unavailable', () => {
  acceptSaves = false;
  cy.intercept('PUT', '**/api/attempts/*/draft', (request) => {
    if (!acceptSaves) request.destroy();
  });
});

Then('I keep my answer and get a warning before leaving', () => {
  cy.contains('[aria-live="polite"]', 'Not saved.', { timeout }).should(
    'be.visible',
  );
  cy.then(() => {
    const confirm = cy.stub().returns(false).as('confirmLeave');
    cy.once('window:confirm', confirm);
  });
  cy.contains('a', 'Back to practice').click();
  cy.get('@confirmLeave').should(
    'have.been.calledWith',
    'Your answer has unsaved changes. Leave anyway?',
  );
  selectedAnswer().should('have.value', answer);
});

When('I retry the draft save after the connection returns', () => {
  cy.then(() => {
    acceptSaves = true;
  });
  startButton('Retry').click();
  cy.contains('[aria-live="polite"]', 'Saved', { timeout }).should(
    'be.visible',
  );
});

When('I submit the practice answer with the grade stream unavailable', () => {
  cy.intercept('GET', '**/api/practice-sessions/*/events', {
    forceNetworkError: true,
  }).as('gradeStream');
  startButton('Submit answer').click();
  cy.wait('@gradeStream');
});
