# Evidence of P30-B: the sign-in page, the footer, Support and two legal drafts

27 December 2026, on the developer's computer, with invented people. No email left the computer. No owner has accepted anything, and no legal adviser has read the drafts.

## What was checked

| Asked for                                                                                                                              | Shown by                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Photograph over the whole left half, shade of 70 percent, words at full strength, dark grey `#24272B` on the right, blue box unchanged | `tests/e2e/support.spec.ts`, "the photograph fills its half", at nine sizes from 1920 to 320 pixels |
| Contrast of words and of the keyboard's outline on the darkest and lightest photograph                                                 | `tests/unit/design.test.ts`: 8.45 to 1 for words, 3.1 to 1 for the outline                          |
| Three footer links, open without signing in                                                                                            | `tests/e2e/support.spec.ts`, "the footer leads"; `tests/e2e/entry.spec.ts`, "every internal link"   |
| A question to support: checked, limited, sent once, erased                                                                             | `tests/integration/support.test.ts`, `tests/e2e/support.spec.ts`                                    |
| Drafts are marked, and hidden in production                                                                                            | `tests/unit/public-pages.test.ts`                                                                   |
| No error in the browser's console, no sideways scrolling                                                                               | `tests/e2e/pages.spec.ts`, `tests/e2e/design.spec.ts`                                               |

## Pictures

The complete run takes them, so they are with its other pictures.

| Page               | Phone                                                | Tablet                                                 | Computer                                                  |
| ------------------ | ---------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------- |
| Sign-in            | [Phone](../p36/p30b-sign-in-phone.webp)              | [Tablet](../p36/p30b-sign-in-tablet.webp)              | [Computer](../p36/p30b-sign-in-desktop.webp)              |
| Support            | [Phone](../p36/p30b-support-phone.webp)              | [Tablet](../p36/p30b-support-tablet.webp)              | [Computer](../p36/p30b-support-desktop.webp)              |
| Terms & Conditions | [Phone](../p36/p30b-terms-and-conditions-phone.webp) | [Tablet](../p36/p30b-terms-and-conditions-tablet.webp) | [Computer](../p36/p30b-terms-and-conditions-desktop.webp) |
| Privacy            | [Phone](../p36/p30b-privacy-phone.webp)              | [Tablet](../p36/p30b-privacy-tablet.webp)              | [Computer](../p36/p30b-privacy-desktop.webp)              |

[A question that was sent](../p36/p30b-support-sent.webp).

## Not checked

A real phone with its keyboard open, a screen reader used by a person, Firefox, and email to a real support address.
