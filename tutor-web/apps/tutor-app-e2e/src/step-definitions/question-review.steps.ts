import { Then, When } from '@badeball/cypress-cucumber-preprocessor';

function generated() {
  return cy.get('section[aria-label="Generated questions"] tp-question-card', {
    timeout: 30_000,
  });
}

When(
  'I ask for two questions about the published photosynthesis lesson',
  () => {
    cy.get('select[formControlName="courseId"]').select('Grade 8 Science');
    cy.get('select[formControlName="lessonId"]').select('How plants make food');
    cy.get('select[formControlName="topicId"]').select('Photosynthesis');
    cy.get('input[formControlName="count"]').clear();
    cy.get('input[formControlName="count"]').type('2');
    cy.contains('button', /^Start$/)
      .should('be.enabled')
      .click();
  },
);

Then('I see two draft questions from the job', () => {
  generated().should('have.length', 2);
  generated().each((card) => {
    cy.wrap(card).contains('mat-chip', 'Draft').should('be.visible');
    cy.wrap(card).contains('mat-chip', 'AI generated').should('be.visible');
    cy.wrap(card).contains('a', 'Source lesson').should('be.visible');
  });
});

When('I approve one draft and reject the other', () => {
  generated()
    .first()
    .within(() => {
      cy.contains('button', /^Approve$/).click();
      cy.contains('mat-chip', 'Approved').should('be.visible');
    });
  generated()
    .last()
    .within(() => {
      cy.contains('button', /^Reject$/).click();
      cy.get('textarea').type('The options need to be more specific.');
      cy.contains('button', /^Reject question$/).click();
    });
});

Then('the generated questions show the recorded review decisions', () => {
  generated().first().contains('mat-chip', 'Approved').should('be.visible');
  generated().last().contains('mat-chip', 'Rejected').should('be.visible');
  generated()
    .last()
    .should('contain.text', 'The options need to be more specific.');
});

Then('I can read the question bank without review controls', () => {
  cy.get('tp-question-card').should('exist');
  cy.contains('a', 'Generate questions').should('not.exist');
  cy.contains('button', /^(New question|Approve|Reject|Edit|Retire)$/).should(
    'not.exist',
  );
});
