// A user-configured check-in (what the user creates in Settings).
export interface CheckIn {
  id: string;
  label: string;
  icon: string;
  isEmoji: boolean;
  color: string;
}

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
