import { SyncInput, SyncMeta } from '@core/data/sync.models';
import { TAG_GROUP_COLOR_TOKENS } from '@shared/helpers/color-tokens';

// -- TAG GROUPS --

export interface TagGroup extends SyncMeta {
  id: string;
  label: string;
  order: number;
  color: string;
}

export type TagGroupInput = SyncInput<TagGroup>;

export interface Tag extends SyncMeta {
  id: string;
  label: string;
  groupId: string; // Which group this tag belongs to
}

export type TagInput = SyncInput<Tag>;

export interface TagWithStats extends Tag {
  count: number;
  dates: number[]; // timestamps
}

export const TAG_GROUP_COLORS = TAG_GROUP_COLOR_TOKENS;

// UI-only storage key for expanded/collapsed tag panels.
export const EXPANDED_TAGS_STORAGE_KEY = 'my_mood_expanded_tags';
