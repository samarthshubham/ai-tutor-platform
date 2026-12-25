import { call, recordRequests } from '../test/api';
import { contentApi } from './content-api';

describe('contentApi', () => {
  it('calls the index and search endpoints', async () => {
    const recorded = recordRequests();
    const query = { courseId: 'c1', query: 'stomata', topK: 3 };

    await contentApi.indexStatus('l1');
    await contentApi.reindex('l1');
    await contentApi.search(query);

    expect(call(recorded, 0)).toMatchObject({
      method: 'GET',
      path: '/api/lessons/l1/index-status',
    });
    expect(call(recorded, 1)).toMatchObject({
      method: 'POST',
      path: '/api/lessons/l1/reindex',
      body: null,
    });
    expect(call(recorded, 2)).toMatchObject({
      method: 'POST',
      path: '/api/content-search',
      body: query,
    });
  });
});
