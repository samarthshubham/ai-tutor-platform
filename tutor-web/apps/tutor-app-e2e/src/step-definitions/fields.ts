function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function labelFor(name: string, selector = 'label') {
  return cy.contains(
    selector,
    new RegExp(`^\\s*${escapeRegExp(name)}(\\s*\\*)?\\s*$`),
  );
}

export function fieldLabelled(
  name: string,
): Cypress.Chainable<JQuery<HTMLElement>> {
  return labelFor(name)
    .invoke('attr', 'for')
    .then((id) => cy.get(`[id="${id}"]`));
}

export function chooseOption(value: string): void {
  cy.get('[role="combobox"]').click();
  cy.contains('[role="option"]', value).click();
}

export function chooseFrom(name: string, value: string): void {
  labelFor(name, 'label[id], div[id]')
    .invoke('attr', 'id')
    .then((id) => cy.get(`[role="combobox"][aria-labelledby~="${id}"]`))
    .click();
  cy.contains('[role="option"]', value).click();
}

export function checkboxLabelled(
  name: string,
): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy.contains('label', name).then(($label) => {
    const id = $label.attr('for');
    const input: JQuery<HTMLElement> = id
      ? Cypress.$(`[id="${id}"]`)
      : $label.find('input[type="checkbox"]');
    return cy.wrap(input);
  });
}
