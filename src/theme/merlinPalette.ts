// Merlin-inspired accent palette for Arcane Kitchen.
// Deep wizards' indigo, amethyst, and arcane-cyan tones that read well with
// white text. Add/remove entries here and every consumer updates.
export const MERLIN_PALETTE = [
  '#70508a', // antique amethyst
  '#4f477f', // ink indigo
  '#0e7490', // arcane teal
  '#7c3aed', // mystic violet
  '#1e40af', // midnight blue
  '#a21caf', // plum magic
  '#3730a3', // indigo night
  '#0b728a', // frost teal — AA contrast with white text
  '#5b21a7', // deep violet
  '#155e75', // dark teal
] as const;

// Use this for transient selected/active UI states so every surface shares
// the same high-contrast Merlin color choices.
export const randomMerlinColor = (): string =>
  MERLIN_PALETTE[Math.floor(Math.random() * MERLIN_PALETTE.length)];
