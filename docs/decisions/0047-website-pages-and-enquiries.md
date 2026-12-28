# 47. The inner pages of the website, enquiries and the way back after signing in

Status: accepted by the product lead with the plan of step W08. The words of the new pages still wait for ICF Nigeria
Date: 28 December 2026

## Context

Step W08 asks for all public pages, a contact form that uses the messages of the portal, and a way from the public directory page through the sign-in to the directory of members. [Record 46](0046-public-website.md) said that the website adds no table. This record replaces that one sentence.

## Decision

- **Content stays in files of the project.** Pages, albums, products, questions and leaders are lists under `src/website`. No system for editors was added, so no editor needs access to the portal.
- **Enquiries have their own table and mailbox.** `contact_enquiry` holds what somebody wrote until the email with it has gone to `CONTACT_EMAIL`. Then the words are erased, as with questions to support ([record 45](0045-support-and-legal-pages.md)). The number, day and category stay. Without a mailbox or email the form is closed and says so.
- **Nothing goes to the address that was typed,** because it could belong to somebody else.
- **Against spam:** only our own pages may send, five an hour for each network and each address, 16 KB at most, and a hidden field that only programs fill in.
- **After signing in a person may come back to one address only,** `/member/directory`. It is a fixed list in `src/app/sign-in/return-to.ts`. Any other address is ignored, and the page behind it still decides who may see it.
- **The shop has a cart and no sale.** The cart is a list in the visitor's own browser. Nothing is sent to the server, and no order exists. Where payment would begin the page says "Not available to buy here yet". Dues stay apart from it.
- **A Google map stands inside the Contact page.** The product lead chose it over a link on 28 December 2026. The security policy lets that one page, and no other, show `https://www.google.com/maps/embed` in a frame. The frame gets no address of our page and cannot lead it elsewhere. Google still learns the network address and browser of each visitor of that page, and may set cookies. The draft of the privacy policy says so.

## Rejected

- **Using the table and form of Support.** The brief asks to keep enquiries apart from questions of members, and two teams may read them.
- **Any address of the portal as a way back.** One mistake in checking it would send people to a false website.
- **Selling through the payment code of the portal.** That code is for invoices of members. A shop needs its own orders, stock, delivery and refunds, and a decision about them.

## Consequences

- ICF Nigeria names the mailbox and says who reads it (D20), and how long the mailbox keeps the words (D21).
- The draft of the privacy policy names this form and the map since 28 December 2026. The privacy lead decides whether the map may load before a visitor agrees (D21).
- Migration 0030 adds one table. An older version of the portal works beside it.
- To sell, the product lead brings the access to Paystack. That is a step of its own, with its own approval.
