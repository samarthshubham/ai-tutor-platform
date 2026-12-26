import {
  After,
  Given,
  Then,
  When,
} from '@badeball/cypress-cucumber-preprocessor';
import { apiRequestAs } from '@tutor-web/e2e-support';
import { checkboxLabelled } from './fields';

const preferencesPath = '/api/notification-preferences';
const waitForPage = 20_000;
let originalPreferences: Cypress.RequestBody | undefined;

Given('Sam has no unread notifications', () => {
  apiRequestAs('student1', {
    method: 'POST',
    path: '/api/notifications/read-all',
  })
    .its('status')
    .should('eq', 204);
});

When("I open Sam's notification menu", () => {
  cy.loginAs('student1');
  cy.visit('/practice');
  cy.get('button[aria-label="Notifications, 1 unread"]', {
    timeout: 65_000,
  }).click();
});

Then(
  'the new assignment opens from the menu and the unread count clears',
  () => {
    cy.intercept('POST', '**/api/notifications/*/read').as(
      'markNotificationRead',
    );
    cy.contains('[role="menuitem"]', 'New practice assigned').click();
    cy.wait('@markNotificationRead')
      .its('response.statusCode')
      .should('eq', 204);
    cy.location('pathname').should('match', /^\/practice\/[^/]+$/);
    cy.get<string>('@assignmentTitle').then((title) => {
      cy.contains('h1', title).should('be.visible');
    });
    cy.get('button[aria-label="Notifications, 0 unread"]').should('be.visible');
  },
);

Given('the parent has default notification preferences', () => {
  originalPreferences = undefined;
  apiRequestAs<Cypress.RequestBody>('parent1', {
    method: 'GET',
    path: preferencesPath,
  })
    .then(({ body, status }) => {
      expect(status).to.eq(200);
      originalPreferences = body;
      return apiRequestAs('parent1', {
        method: 'PUT',
        path: preferencesPath,
        body: { emailEnabled: true, mutedTypes: [] },
      });
    })
    .its('status')
    .should('eq', 200);
});

When('I switch off notification email and mute practice grades', () => {
  cy.contains('h2', 'Inbox', { timeout: waitForPage }).should('be.visible');
  cy.contains('h2', 'Preferences').should('be.visible');
  cy.get('[role="switch"][aria-labelledby="email-notifications-label"]', {
    timeout: waitForPage,
  }).click();
  checkboxLabelled('Practice graded').check();
  cy.contains('button', 'Save preferences').click();
  cy.contains('[role="status"]', 'Preferences saved.').should('be.visible');
});

Then('the notification preferences survive a reload', () => {
  cy.reload();
  cy.contains('h2', 'Inbox', { timeout: waitForPage }).should('be.visible');
  cy.contains('h2', 'Preferences').should('be.visible');
  cy.get('[role="switch"][aria-labelledby="email-notifications-label"]', {
    timeout: waitForPage,
  }).should(($switch) => {
    const on = $switch.is('input')
      ? $switch.prop('checked')
      : $switch.attr('aria-checked') === 'true';
    expect(on, 'email notifications on').to.equal(false);
  });
  checkboxLabelled('Practice graded').should('be.checked');
  cy.contains('label', /^\s*Practice assigned\s*$/).should('not.exist');
});

After({ tags: '@parent-preferences' }, () => {
  if (originalPreferences) {
    apiRequestAs('parent1', {
      method: 'PUT',
      path: preferencesPath,
      body: originalPreferences,
    })
      .its('status')
      .should('eq', 200);
  }
});
