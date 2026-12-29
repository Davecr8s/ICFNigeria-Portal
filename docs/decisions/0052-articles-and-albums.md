# 52. Articles and albums of the website

Status: accepted by the product lead for development on this computer (dashboard step A3.2). ICF Nigeria has not yet said who may publish in its name
Date: 29 December 2026

## Context

[Record 51](0051-lists-and-pictures.md) made lists and pictures editable. A list has one draft for all its entries. That does not suit news: two articles are written at different times, and publishing one must not publish the other.

## Decision

- **Each article and each album has its own draft and versions**, in the same two tables, named `article:<address>` and `album:<address>`. No table or migration was added.
- **The address is made from the title at the first publication and never changes.** If another one has it, a number follows. An address is never given to a second article, also after the first was taken off.
- **Taking one off the website is a new, empty version with a reason.** Visitors, the search and the homepage stop showing it at once. Its versions stay, and publishing brings it back at the same address.
- **An article says who at ICF Nigeria approved it and when.** Without both, the live website does not show it. The editor and the list say so. On test copies it appears, marked as a draft.
- **The articles and albums of today are the first version** of each. They stay in the program and can always be restored.
- **Search reads everything again only after a publication.** Otherwise it asks only how many publications there are.

## Rejected

- **Deleting an article.** Nobody could then see what ICF Nigeria once published, or bring it back.
- **Changing the address with the title.** Links from other websites and emails would break.
- **Publishing by itself on a chosen day.** Nobody asked for it, and it needs a job that watches the time. The day of an article only sets its place.

## Consequences

- The approval is a name and a day that the super admin writes down. The program cannot know whether it was given. The signed approval belongs outside the repository.
- A change to an approved article keeps the approval that is written there. The editor asks for a new one when the meaning changes.
- While the database does not answer, visitors see the first versions of the program, also of something that was taken off.
- A photograph that came with the program can still be opened by somebody who knows its address after its album was taken off. An added photograph cannot.
- A link in a text may lead to an article that does not exist or was taken off. Only the form of the address is checked.
- An album holds at most 100 photographs. An article holds at most 40,000 characters and one photograph.
