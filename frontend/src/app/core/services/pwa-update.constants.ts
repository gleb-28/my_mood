/** localStorage marker set before reloading into a newly activated app version. */
export const PENDING_UPDATE_KEY = 'my_mood_pwa_update_pending';

/** localStorage key storing the app version last seen by this device. */
export const LAST_SEEN_VERSION_KEY = 'my_mood_last_seen_version';

/** Duration of the post-update version toast. */
export const UPDATE_TOAST_DURATION_MS = 3000;

/** How often to check for a new app version and when to re-show a dismissed banner. */
export const UPDATE_CHECK_INTERVAL_MS = 2 * 60 * 1000;
