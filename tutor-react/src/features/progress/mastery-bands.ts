import type { TopicMastery } from '../../api/models';
import type { StatusTone } from '../../ui/StatusChip';

export const BAND_TONE: Record<TopicMastery['band'], StatusTone> = {
  BEGINNING: 'error',
  DEVELOPING: 'info',
  SECURE: 'success',
};

export const BAND_LABEL: Record<TopicMastery['band'], string> = {
  BEGINNING: 'Beginning',
  DEVELOPING: 'Developing',
  SECURE: 'Secure',
};

export const percent = new Intl.NumberFormat('en-US', { style: 'percent' });
export const decimal = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});
