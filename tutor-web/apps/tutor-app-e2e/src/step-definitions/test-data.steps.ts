import { AfterStep } from '@badeball/cypress-cucumber-preprocessor';
import { flushCreatedTestData } from '@tutor-web/e2e-support';

AfterStep(() => flushCreatedTestData());
