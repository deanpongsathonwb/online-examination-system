import { UI } from '../constants';

const BANGKOK_TIMEZONE = 'Asia/Bangkok';

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
  timeZone: BANGKOK_TIMEZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('th-TH', {
  timeZone: BANGKOK_TIMEZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatThaiDate(isoString: string | null | undefined): string {
  if (!isoString) return UI.common.dash;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return UI.common.dash;
  return dateFormatter.format(date);
}

export function formatThaiDateTime(isoString: string | null | undefined): string {
  if (!isoString) return UI.common.dash;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return UI.common.dash;
  return dateTimeFormatter.format(date);
}

export function formatDurationSeconds(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  if (mins === 0) {
    return `${secs} ${UI.common.secondsUnit}`;
  }
  return `${mins} ${UI.common.minutesUnit} ${secs} ${UI.common.secondsUnit}`;
}

export function formatCountdown(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function toLocalDateTimeInput(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const offsetMs = 7 * 60 * 60 * 1000; // Asia/Bangkok UTC+7
  const local = new Date(date.getTime() + offsetMs);
  return local.toISOString().slice(0, 16);
}

export function fromLocalDateTimeInput(localInput: string): string {
  if (!localInput) return new Date().toISOString();
  return new Date(`${localInput}:00+07:00`).toISOString();
}
