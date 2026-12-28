/**
 * Every approved foreground and background pair. A unit test recalculates each ratio from theme.css.
 * Text needs 4.5. Focus outlines and control edges need 3.
 */
type Pair = {
  use: string;
  foreground: string;
  background: string;
  ratio: number;
  kind?: 'edge';
};

export const colorPairs: Pair[] = [
  { use: 'Main text', foreground: 'ink', background: 'paper', ratio: 16.94 },
  { use: 'Large headings', foreground: 'emphasis', background: 'paper', ratio: 15.48 },
  { use: 'Reading text', foreground: 'body', background: 'white', ratio: 15.96 },
  { use: 'Supporting text', foreground: 'muted', background: 'paper', ratio: 6.6 },
  { use: 'Disabled control', foreground: 'muted', background: 'line', ratio: 5.2 },
  { use: 'Links', foreground: 'indigo', background: 'paper', ratio: 9.37 },
  { use: 'Primary button', foreground: 'white', background: 'indigo', ratio: 9.89 },
  { use: 'Primary button, hover', foreground: 'white', background: 'indigo-dark', ratio: 13.04 },
  { use: 'Danger button', foreground: 'white', background: 'danger', ratio: 7.52 },
  { use: 'Danger button, hover', foreground: 'white', background: 'danger-dark', ratio: 10.28 },
  { use: 'Cyan label', foreground: 'ink', background: 'cyan', ratio: 6.57 },
  { use: 'Text on dark', foreground: 'white', background: 'ink', ratio: 17.87 },
  { use: 'Text on graphite', foreground: 'white', background: 'graphite', ratio: 14.99 },
  { use: 'Accent on dark', foreground: 'cyan', background: 'ink', ratio: 6.57 },
  { use: 'Button on dark, hover', foreground: 'ink', background: 'white', ratio: 17.87 },
  { use: 'Text on a shaded photograph', foreground: 'white', background: 'shaded', ratio: 8.45 },
  { use: 'Success', foreground: 'success', background: 'success-soft', ratio: 6.45 },
  { use: 'Warning', foreground: 'warning', background: 'warning-soft', ratio: 6.87 },
  { use: 'Danger', foreground: 'danger', background: 'danger-soft', ratio: 6.46 },
  { use: 'Information', foreground: 'info', background: 'info-soft', ratio: 7.36 },
  { use: 'Alert text, success', foreground: 'body', background: 'success-soft', ratio: 14.09 },
  { use: 'Alert text, warning', foreground: 'body', background: 'warning-soft', ratio: 14.25 },
  { use: 'Alert text, danger', foreground: 'body', background: 'danger-soft', ratio: 13.71 },
  { use: 'Alert text, information', foreground: 'body', background: 'info-soft', ratio: 13.72 },
  { use: 'Error message', foreground: 'danger', background: 'paper', ratio: 7.13 },
  { use: 'Focus outline', foreground: 'indigo', background: 'paper', ratio: 9.37, kind: 'edge' },
  { use: 'Focus on dark', foreground: 'cyan', background: 'ink', ratio: 6.57, kind: 'edge' },
  {
    use: 'Focus on indigo',
    foreground: 'cyan',
    background: 'indigo-dark',
    ratio: 4.8,
    kind: 'edge',
  },
  {
    use: 'Focus on a shaded photograph',
    foreground: 'cyan',
    background: 'shaded',
    ratio: 3.1,
    kind: 'edge',
  },
  {
    use: 'Focus on graphite',
    foreground: 'cyan',
    background: 'graphite',
    ratio: 5.51,
    kind: 'edge',
  },
  { use: 'Input edge', foreground: 'control', background: 'white', ratio: 3.76, kind: 'edge' },
  {
    use: 'Input edge on paper',
    foreground: 'control',
    background: 'paper',
    ratio: 3.57,
    kind: 'edge',
  },
  {
    use: 'Invalid input edge',
    foreground: 'danger',
    background: 'white',
    ratio: 7.52,
    kind: 'edge',
  },
];
