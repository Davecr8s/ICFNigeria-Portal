# Dependencies

Checked 24 December 2026 against the npm registry and installed licence files. A unit test fails if a direct package is missing
here. Exact versions are in `package-lock.json`.

## Used by the running portal

| Package                                                              | Version | Licence    | Why it is needed                                                             |
| -------------------------------------------------------------------- | ------- | ---------- | ---------------------------------------------------------------------------- |
| `next`                                                               | 16.5    | MIT        | Web framework                                                                |
| `react`, `react-dom`                                                 | 19.3    | MIT        | User interface                                                               |
| `better-auth`                                                        | 1.7     | MIT        | Sign-in, sessions, two-step verification                                     |
| `drizzle-orm`                                                        | 0.45    | Apache-2.0 | Typed SQL                                                                    |
| `pg`                                                                 | 8.23    | MIT        | PostgreSQL connection                                                        |
| `pg-boss`                                                            | 12.43   | MIT        | Background jobs in PostgreSQL                                                |
| `zod`                                                                | 4.6     | MIT        | Input and settings validation                                                |
| `pino`                                                               | 10.4    | MIT        | Structured logs with redaction                                               |
| `sharp`                                                              | 0.35    | Apache-2.0 | Checks pictures and draws headshots again. Next.js already brought it        |
| `server-only`                                                        | 0.0.1   | MIT        | Stops server code reaching the browser                                       |
| `pdfkit`                                                             | 0.21.0  | MIT        | Draws the certificates as PDF, with our own font files. Fixed to one version |
| `uqr`                                                                | 0.1     | MIT        | Draws the two-step QR code in the browser. No dependencies                   |
| `@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit` | 3.35.3  | MIT        | The page editor. Loaded only there. Fixed to one version                     |
| `@fontsource-variable/inter`, `@fontsource-variable/space-grotesk`   | 5.3     | OFL-1.1    | Fonts served by us                                                           |

## Used to build and test

| Package                                                                         | Version          | Licence    | Why it is needed                     |
| ------------------------------------------------------------------------------- | ---------------- | ---------- | ------------------------------------ |
| `typescript`                                                                    | 6.0              | Apache-2.0 | Type checking                        |
| `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom`, `@types/pdfkit` | Match runtime    | MIT        | Types                                |
| `eslint`, `eslint-config-next`, `eslint-config-prettier`                        | 9.39, 16.5, 10.2 | MIT        | Lint and module boundaries           |
| `prettier`                                                                      | 3.10             | MIT        | Formatting                           |
| `tailwindcss`, `@tailwindcss/postcss`                                           | 4.3              | MIT        | Styles                               |
| `drizzle-kit`                                                                   | 0.31             | MIT        | Generates migration SQL              |
| `esbuild`, `tsx`                                                                | 0.28, 4.23       | MIT        | Build and run scripts and the worker |
| `vitest`                                                                        | 5.1              | MIT        | Unit and database tests              |
| `@playwright/test`                                                              | 1.66             | Apache-2.0 | Browser tests                        |

## Held back on purpose

| Package       | Latest | Reason                                      |
| ------------- | ------ | ------------------------------------------- |
| `typescript`  | 7.1    | The lint tools support versions below 6.1   |
| `eslint`      | 10.17  | `eslint-plugin-react` does not list support |
| `@types/node` | 26     | Must match Node.js 24                       |

## Licences to know about

The image library inside `sharp` is LGPL-3.0 and `lightningcss` is MPL-2.0. Both are used unmodified as separate files.
The Inter font files in `assets/fonts` are the same font as the website's, unpacked for `pdfkit`, under OFL-1.1.
Browser data is under CC-BY-4.0. If the software is ever distributed rather than hosted, have the notices reviewed.

## Rules

Add a package only when it replaces meaningful work or risk. Check its maintenance, licence, compatibility and install scripts,
and record it here. Review updates monthly and security advisories at once.
