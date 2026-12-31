import { formatDateISO } from '@/shared/date-utils';

export function parseDateString(val?: string | null): string {
  if (val && val.trim()) {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.split('T')[0].split(' ')[0];
    }
  }
  return formatDateISO(new Date());
}

export function parseTimeString(val?: string | null): { hour: number; minute: number } {
  if (val && val.trim()) {
    let timePart = '';
    const trimmed = val.trim();
    if (trimmed.includes('T')) {
      timePart = trimmed.split('T')[1]?.slice(0, 5) || '';
    } else if (trimmed.includes(':')) {
      const parts = trimmed.split(/\s+/);
      timePart = (parts.length > 1 ? parts[1] : parts[0]).slice(0, 5);
    }
    if (timePart) {
      const [h, m] = timePart.split(':').map((num) => parseInt(num, 10));
      if (!isNaN(h) && !isNaN(m)) {
        return {
          hour: Math.max(0, Math.min(23, h)),
          minute: Math.max(0, Math.min(59, m)),
        };
      }
    }
  }
  const now = new Date();
  return { hour: now.getHours(), minute: now.getMinutes() };
}
