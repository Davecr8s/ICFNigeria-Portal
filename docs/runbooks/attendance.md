# Runbook: attendance from Zoom or a file

For the Education Director and the Education team. **Draft until D11, D13 and D21.** The portal has no connection to the real Zoom. It reads a file that you download from Zoom or fill in yourself. Rules behind it: decisions [29](../decisions/0029-zoom-and-attendance.md) and [30](../decisions/0030-who-qualifies.md). What Zoom offers: [Zoom](../zoom.md).

## Before the event

1. Ask people to join Zoom **with the email address they registered with.** Everybody who does is matched without work.
2. If Zoom registration is used, turn on the question for the email address.
3. Check that the event has an approved attendance rule. An event keeps its first rule for good.

## Get the file

- **From Zoom:** the host downloads the participants report, with every join and leave, not the short version with one line for each person. Do not open and save it in Excel: that can change dates.
- **Without Zoom:** download the empty file on the "Attendance" page and fill in one line for each time somebody came and went.

We have not seen a real report of ICF Nigeria's account (D13). The first real one needs time and a second pair of eyes.

## Add it

1. Choose the event and send the file.
2. Say which row holds the headings, and what each column is.
3. Say how dates are written and the time zone of the file. If you do not know, compare one line with when the event really began.
4. Read the result. Good rows and rows with a problem are listed with the reason.
5. Add it. Rows with a problem stay out only with a reason from you.

A corrected file replaces the first one, with a reason. Both are kept. After a list was sent for approval nothing can be replaced, so withdraw the list first.

## Say who each row is

Only an exact registration number or email address matches by itself. For every other row choose one answer and say how you know:

| The row                                  | Answer                                                                 |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| Another address of somebody with a place | Their registration. Ask them, or compare with an address that you know |
| Somebody who never registered            | Came without registering. They cannot qualify                          |
| "Recording" or "Assistant"               | Not a person                                                           |
| The same line twice                      | A repeat                                                               |

**A similar name is a hint, never a proof.** Until every row has an answer, the portal calls nobody absent.

## Who qualifies

- Time that overlaps counts once. A gap between two joins does not count. Nothing is rounded up.
- Only the planned time counts, unless the approved rule says otherwise.
- An exception needs a reason and some attendance. The approver sees it apart.

Then send the list: see [certificates](certificates.md).

## If something is wrong

| What                               | Do this                                                                                         |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| Everybody seems absent             | The time zone or the order of day and month is wrong. Send the file again with the right choice |
| Somebody says that they were there | Look for their other address among the rows. Correct it before the list is approved             |
| The list was approved already      | It stays. Ask for a correction or a withdrawal of the single certificate                        |
| A Zoom task failed                 | It never takes away a place. On this practice version, **Try again**                            |

## For the technical contact

`ATTENDANCE_MODE`, `ELIGIBILITY_MODE` and `ZOOM_MODE`. The code refuses all three on production, and on staging until files can be stored (D19). Keep attendance files out of email and out of this project: they hold names and addresses.
