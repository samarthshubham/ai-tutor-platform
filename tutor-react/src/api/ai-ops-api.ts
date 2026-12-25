import { apiGet } from './http';
import type {
  AiCall,
  AiCallQuery,
  AiUsageRange,
  AiUsageRow,
  Page,
} from './models';

export const aiOpsApi = {
  usage: (range: AiUsageRange = {}) =>
    apiGet<AiUsageRow[]>('/api/ai/usage', { query: { ...range } }),
  calls: (query: AiCallQuery = {}) =>
    apiGet<Page<AiCall>>('/api/ai/calls', { query: { ...query } }),
};
