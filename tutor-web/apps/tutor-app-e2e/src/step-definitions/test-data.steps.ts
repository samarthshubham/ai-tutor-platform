import { AfterStep } from '@badeball/cypress-cucumber-preprocessor';
import { flushCreatedTestData, trackTestData } from '@tutor-web/e2e-support';

trackTestData();
AfterStep(() => flushCreatedTestData());
