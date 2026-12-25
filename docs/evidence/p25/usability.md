# Usability checks, Release 1A

25 December 2026. Developer checks on one computer, with invented people, in Chromium only. **No person with a screen reader and no real phone was used.**

## Sizes and keyboard

- Every page that five roles can open (applicant, member, Membership Director, Finance Director, President) was opened at 320, 390, 640, 768 and 1440 pixels. Nothing stuck out sideways. 320 and 640 pixels are what a
  1280 pixel screen shows at 400% and 200% zoom.
- Every button and field was at least 24 by 24 pixels.
- With the Tab key alone, every control on those pages was reached. The focus was visible, in view and not covered.

## Accessibility scan

axe scanned each page of six roles and five public pages at 320, 390, 768 and 1440 pixels: 284 scans, no violation. An automatic scan finds only part of the problems a person would.

## Slow connection

Simulated: 400 kbit/s in each direction, 400 ms of delay, and a processor four times slower. Times are from the request.

| Page                              | First heading seen | Everything loaded | Sent   |
| --------------------------------- | ------------------ | ----------------- | ------ |
| Home, first visit                 | 0.8 s              | 8.0 s             | 265 KB |
| Sign in                           | 0.9 s              | 2.9 s             | 31 KB  |
| After signing in: your membership | 3.1 s              | 3.1 s             | 26 KB  |
| Your profile                      | 1.1 s              | 2.8 s             | 37 KB  |
| Renew                             | 0.9 s              | 2.6 s             | 17 KB  |
| Your invoices                     | 0.9 s              | 2.5 s             | 14 KB  |

ICF Nigeria has not agreed a time (D20). The test fails if a page needs more than 15 seconds or 700 KB. Those are our own limits, to notice a page that grows.

## Found and corrected

- After a correct password the Sign in button looked ready again while the next page was loading.
- A page that was not found inside the signed-in area had two main regions.
