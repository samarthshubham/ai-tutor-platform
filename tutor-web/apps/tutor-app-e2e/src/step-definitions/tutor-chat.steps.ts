import { After, Then, When } from '@badeball/cypress-cucumber-preprocessor';
import { apiRequestAs } from '@tutor-web/e2e-support';
import { chooseFrom, fieldLabelled } from './fields';

const query =
  'A green plant builds sugar from carbon dioxide and water using energy from light. This process is called photosynthesis. The sugar contains chemical energy.';
const prompt = `Search my lessons for: ${query}`;
const reply =
  'What does your lesson say about this? Look for a clue in the examples.';
let chatId: string | undefined;
let consoleErrors: string[];

After({ tags: '@ui' }, () => {
  if (chatId) {
    apiRequestAs('student1', {
      method: 'DELETE',
      path: `/api/chat/conversations/${chatId}`,
    })
      .its('status')
      .should('eq', 204);
    chatId = undefined;
  }
});

When('I start a Tutor chat conversation for Science', () => {
  chatId = undefined;
  consoleErrors = [];
  cy.on('window:before:load', (window) => {
    const originalError = window.console.error.bind(window.console);
    cy.stub(window.console, 'error').callsFake((...messages: unknown[]) => {
      consoleErrors.push(messages.map(String).join(' '));
      originalError(...messages);
    });
  });
  cy.visit('/chat');
  cy.intercept('POST', '**/api/chat/conversations').as('createChat');
  cy.contains('button', 'New conversation').click();
  cy.get('body').then(($body) => {
    if ($body.find('[role="combobox"]').length) {
      chooseFrom('Course', 'Grade 8 Science');
      cy.contains('button', /^\s*Start\s*$/).click();
    }
  });
  cy.wait('@createChat').then(({ response }) => {
    expect(response?.statusCode).to.eq(201);
    chatId = response?.body.id;
    expect(chatId).to.be.a('string');
  });
  cy.location('pathname').should('match', /^\/chat\/.+/);
});

When('I ask the tutor to search my lessons', () => {
  fieldLabelled('Message')
    .should('be.enabled')
    .type(`${prompt}{enter}`, { delay: 0 });
  cy.get('[aria-label="Messages"]').should('contain.text', prompt);
});

Then('the reply contains a link to the lesson on photosynthesis', () => {
  cy.contains('article[aria-label="Tutor"]', reply).should('be.visible');
  cy.contains('[aria-label="Sources"] a', 'How plants make food')
    .should('have.attr', 'href')
    .and('match', /^\/lessons\/.+/);
  cy.contains('[aria-label="Sources"] a', 'How plants make food').click();
  cy.contains('h1', 'How plants make food').should('be.visible');
  cy.then(() => expect(consoleErrors, 'browser console errors').to.be.empty);
});

Then('the conversation history survives a reload', () => {
  cy.then(() => cy.visit(`/chat/${chatId}`));
  cy.reload();
  cy.get('main', { timeout: 15_000 }).should(($main) => {
    expect(consoleErrors, 'browser console errors').to.deep.equal([]);
    const messages = $main.find('[aria-label="Messages"]');
    expect(messages).to.contain.text(prompt);
    expect(messages).to.contain.text(reply);
  });
});

Then('I can delete the conversation after confirming', () => {
  cy.intercept('DELETE', '**/api/chat/conversations/*').as('deleteChat');
  cy.then(() =>
    cy
      .get(`nav[aria-label="Conversations"] a[href="/chat/${chatId}"]`)
      .closest('li')
      .contains('button', 'Delete')
      .click(),
  );
  cy.get('[role="dialog"]', { timeout: 10_000 })
    .contains('button', 'Delete')
    .click();
  cy.wait('@deleteChat').its('response.statusCode').should('eq', 204);
  cy.location('pathname').should('eq', '/chat');
  cy.then(() => {
    cy.get(`nav a[href="/chat/${chatId}"]`).should('not.exist');
    chatId = undefined;
  });
});

When('I request an invalid tutor reply', () => {
  fieldLabelled('Message')
    .should('be.enabled')
    .type('Simulate an invalid tutor reply{enter}', { delay: 0 });
});

Then('the tutor offers to retry without displaying internal text', () => {
  cy.contains('article[aria-label="Tutor"] button', 'Retry').should(
    'be.visible',
  );
  cy.get('article[aria-label="Tutor"]')
    .should('contain.text', 'The tutor is not available right now')
    .and('not.contain.text', 'echoed text')
    .and('not.contain.text', 'student_message');
});

Then('the failed exchange is absent after reloading', () => {
  cy.reload();
  cy.get('[aria-label="Messages"]')
    .should('contain.text', 'No messages yet')
    .and('not.contain.text', 'Simulate an invalid tutor reply');
  cy.then(() => expect(consoleErrors, 'browser console errors').to.be.empty);
});
