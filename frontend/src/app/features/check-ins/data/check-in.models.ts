import { SyncInput, SyncMeta } from '@core/data/sync.models';

// A user-configured check-in (what the user creates in Settings).
export interface CheckIn extends SyncMeta {
  id: string;
  label: string;
  icon: string;
  isEmoji: boolean;
  color: string;
}

/** A new or edited check-in before the repository stamps sync metadata. */
export type CheckInInput = SyncInput<CheckIn>;

export const CHECK_IN_COLORS = [
  '#E65747',
  '#f97316',
  '#FF9808',
  '#637545',
  '#4ADD82',
  '#123458',
  '#9FA0FF',
  '#6061B6',
  '#FF6082',
  '#3A506B',
];
