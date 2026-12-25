import type { QuestionGenerationJob } from '../../api/models';

export function jobActive(job: QuestionGenerationJob): boolean {
  return job.status === 'PENDING' || job.status === 'RUNNING';
}
