# 38. Loading, messages, long lists and what browsers may keep

Status: accepted
Date: 26 December 2026
Type: architecture
Answers: the technical part of UX-01 and UX-02. Does not answer D20 (agreed times and numbers)
Decided by: the product lead, with the P35 plan

**Decision, loading:** no `loading.tsx`. A notice in the page shell says "Loading…" after 0.4 seconds and offers "Try again" after 12.

**Why:** a loading file sends its answer before access was checked. A refusal would then look like a page that worked, and a missing page would not be a 404.

**Decision, messages:** the place for a message always exists. A refusal names its field (`refused` in `src/app/refused.ts`), and the focus goes there. When a form leaves the page after it worked, the top of the page says what happened. When the answer has arrived but the page is not redrawn within 4 seconds, the form says so in words. After a lost connection the portal says that it does not know whether the change was saved.

**Decision, long lists:** a list that can grow has pages, or shows at most 100 (`mostShown`) and says so. It never stops in silence.

**Decision, caching:** browsers may keep the logo and the approved photographs for one day. Everything else is `no-store`. Nothing is kept on the server for several people.

**Decision, browsers:** the tests of pages and accessibility also run in WebKit, the engine of Safari. It is a second download for developers, and not a new package. Firefox is not tested.

**Consequences:** a new photograph under an old name can take a day to appear, so give it a new name. A new form uses `ActionForm` and gets all of this.

**Changed by:** nothing yet.
