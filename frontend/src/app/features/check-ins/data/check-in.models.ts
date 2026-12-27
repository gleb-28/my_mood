import { SyncInput, SyncMeta } from '@core/data/sync.models';
import { METRIC_COLOR_TOKENS } from '@shared/helpers/color-tokens';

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

export const CHECK_IN_COLORS = METRIC_COLOR_TOKENS;
