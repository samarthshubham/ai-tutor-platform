import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AiCall, AiCallQuery, AiUsageRange, AiUsageRow } from './ai-ops';
import { Page } from './page';
import { toHttpParams } from './query-params';

@Injectable({ providedIn: 'root' })
export class AiOpsApi {
  private readonly http = inject(HttpClient);

  usage(range: AiUsageRange = {}) {
    return this.http.get<AiUsageRow[]>('/api/ai/usage', {
      params: toHttpParams(range),
    });
  }

  calls(query: AiCallQuery = {}) {
    return this.http.get<Page<AiCall>>('/api/ai/calls', {
      params: toHttpParams(query),
    });
  }
}
