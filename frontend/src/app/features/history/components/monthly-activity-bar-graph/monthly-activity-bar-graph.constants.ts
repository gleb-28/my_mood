/** Short month labels for a January–December bar graph. */
export const MONTH_LABELS = Array.from({ length: 12 }, (_, month) =>
  new Date(2024, month, 1).toLocaleDateString(undefined, { month: 'short' }),
);
