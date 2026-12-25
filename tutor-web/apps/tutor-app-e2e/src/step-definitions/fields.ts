function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function fieldLabelled(
  name: string,
): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy
    .contains('label', new RegExp(`^\\s*${escapeRegExp(name)}(\\s*\\*)?\\s*$`))
    .invoke('attr', 'for')
    .then((id) => cy.get(`[id="${id}"]`));
}

export function chooseOption(value: string): void {
  cy.get('[role="combobox"]').click();
  cy.contains('[role="option"]', value).click();
}
