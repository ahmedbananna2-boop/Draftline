import {
  BookOpen,
  Clapperboard,
  Drama,
  Feather,
  Gamepad2,
  Layers,
  type LucideIcon,
} from 'lucide-react';
import type { FormatId, SectionStatus } from '../core/types.ts';

export const FORMAT_ICONS: Record<FormatId, LucideIcon> = {
  novel: BookOpen,
  screenplay: Clapperboard,
  stage: Drama,
  comic: Layers,
  game: Gamepad2,
  freeform: Feather,
};

export function FormatGlyph({
  format,
  size = 18,
  strokeWidth = 1.8,
}: {
  format: FormatId;
  size?: number;
  strokeWidth?: number;
}) {
  const Icon = FORMAT_ICONS[format];
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}

export const STATUS_OPTIONS: { value: SectionStatus; label: string }[] = [
  { value: 'idea', label: 'Idea' },
  { value: 'draft', label: 'Draft' },
  { value: 'revised', label: 'Revised' },
  { value: 'done', label: 'Done' },
];

export function statusLabel(status: SectionStatus): string {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label ?? 'Idea';
}

export function relativeTime(iso: string, now: number = Date.now()): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '';
  const diff = Math.max(0, now - time);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return 'just now';
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '·';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatCount(value: number): string {
  return value.toLocaleString();
}

export function percent(value: number, goal: number): number {
  if (goal <= 0) return 0;
  return Math.min(100, Math.round((value / goal) * 100));
}
