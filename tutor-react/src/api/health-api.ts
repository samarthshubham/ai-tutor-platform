import { apiGet } from './http';
import type { Health } from './models';

export const healthApi = {
  get: () => apiGet<Health>('/actuator/health'),
};
