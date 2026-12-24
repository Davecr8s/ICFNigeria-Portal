# Design

The Board approved the logo, colours and photographs ([decision 8](decisions/0008-brand.md)). Run the app and open `/style-guide` to see every component and state. The page does
not exist in production.

## Direction

Calm, editorial and direct. Public pages use a short, heavy headline on warm paper, one photograph and an indigo panel holding
the main action. Signed-in areas stay quiet: white surfaces, thin borders, one obvious next step. TACE Global inspired the
energy only; none of its assets, wording or layouts are used.

## Rules

- Colours, type and spacing live only in `src/ui/theme.css`. Approved pairs live in `src/ui/color-pairs.ts`, and a unit test
  recalculates each one.
- Indigo carries links, buttons and focus. Cyan is an accent: under dark text or on dark areas, never text or icons on white.
- Every status has words and an icon. Colour alone never carries meaning.
- Space Grotesk is for reading and controls. Inter 900 is for public headlines only. Both are served by us under OFL-1.1.
- Controls are at least 44 pixels high. Tables become labelled blocks on phones.
- Photographs change only when someone asks. Nothing plays by itself.
- Write the fewest words that work.

## Logo and photographs

Originals stay in `images/`, outside Git.

| File                                                | Use                       | Still useful                                                                  |
| --------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------- |
| `public/brand/icf-nigeria.png`                      | Header, on white only     | ICF brand guidelines and a vector file                                        |
| `public/brand/icf-nigeria-white.png`                | Dark areas: indigo or ink | Check against ICF brand guidelines. Made by us from the supplied logo's shape |
| `public/hero/*.webp` (five photographs, four sizes) | Home page                 | Nothing                                                                       |

The photographs are generated. Describe the scene in alternative text, and never present the people as members.

A new hero photograph needs a 6 to 5 shape at 1800 by 1500, 768 by 640, 720 by 600 and 390 by 325 pixels, with faces away from the
bottom right corner.

## Evidence

Screens at 390, 768 and 1440 pixels are in [evidence/p04](evidence/p04).
