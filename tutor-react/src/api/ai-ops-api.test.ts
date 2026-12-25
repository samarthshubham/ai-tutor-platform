import { call, recordRequests } from '../test/api';
import { aiOpsApi } from './ai-ops-api';

describe('aiOpsApi', () => {
  it('calls the usage and call log endpoints', async () => {
    const recorded = recordRequests();

    await aiOpsApi.usage({ from: '2026-12-01', to: '2026-12-25' });
    await aiOpsApi.calls({ feature: 'GRADING', outcome: 'TIMEOUT', page: 1 });
    await aiOpsApi.usage();

    expect(call(recorded, 0)).toMatchObject({
      path: '/api/ai/usage',
      query: { from: '2026-12-01', to: '2026-12-25' },
    });
    expect(call(recorded, 1)).toMatchObject({
      path: '/api/ai/calls',
      query: { feature: 'GRADING', outcome: 'TIMEOUT', page: '1' },
    });
    expect(call(recorded, 2).query).toEqual({});
  });
});
