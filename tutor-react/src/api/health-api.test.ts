import { http, HttpResponse } from 'msw';
import { server } from '../test/server';
import { healthApi } from './health-api';

describe('healthApi', () => {
  it('reads the actuator health', async () => {
    server.use(
      http.get('*/actuator/health', () => HttpResponse.json({ status: 'UP' })),
    );

    await expect(healthApi.get()).resolves.toEqual({ status: 'UP' });
  });
});
