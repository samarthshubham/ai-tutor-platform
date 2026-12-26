import { addCucumberPreprocessorPlugin } from '@badeball/cypress-cucumber-preprocessor';
import { createEsbuildPlugin } from '@badeball/cypress-cucumber-preprocessor/esbuild';
import createBundler from '@bahmutov/cypress-esbuild-preprocessor';
import { nxE2EPreset } from '@nx/cypress/plugins/cypress-preset';
import { registerTestDataCleanup } from '@tutor-web/e2e-support/node';
import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    ...nxE2EPreset(__filename, { cypressDir: 'src' }),
    baseUrl: 'http://localhost:4310',
    specPattern: 'src/features/**/*.feature',
    supportFile: 'src/support/e2e.ts',
    video: false,
    env: {
      apiUrl: 'http://localhost:9190',
      keycloakUrl: 'http://localhost:8180',
      webUrl: 'http://localhost:4310',
    },
    async setupNodeEvents(on, config) {
      await addCucumberPreprocessorPlugin(on, config);
      on(
        'file:preprocessor',
        createBundler({ plugins: [createEsbuildPlugin(config)] }),
      );
      await registerTestDataCleanup(on, config);
      return config;
    },
  },
});
