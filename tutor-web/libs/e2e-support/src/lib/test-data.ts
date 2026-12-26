import {
  CREATE_PATHS,
  createdResource,
  type TestResource,
} from './test-resources';

const created: TestResource[] = [];

export function ownTestData(
  resources: TestResource[],
): Cypress.Chainable<null> {
  return cy.task<null>('testData:own', resources, { log: false });
}

export function flushCreatedTestData(): void {
  if (created.length === 0) return;
  ownTestData(created.splice(0));
}

export function trackTestData(): void {
  beforeEach(() => {
    created.length = 0;
    for (const path of CREATE_PATHS) {
      cy.intercept({ method: 'POST', pathname: path }, (request) => {
        request.on('response', (response) => {
          const resource = createdResource(
            'POST',
            path,
            response.statusCode,
            response.body,
          );
          if (resource) created.push(resource);
        });
      });
    }
  });

  afterEach(() => {
    flushCreatedTestData();
    cy.task('testData:cleanUp', null, { log: false, timeout: 180_000 });
  });
}
