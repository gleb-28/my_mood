export interface AppSettings {
  id: 'singleton'; // Always a single settings document
  weekStartDay: 0 | 1; // 0 = Sunday, 1 = Monday
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'singleton',
  weekStartDay: 1, // Default to Monday
};

export const SETTINGS_ID: AppSettings['id'] = 'singleton';
