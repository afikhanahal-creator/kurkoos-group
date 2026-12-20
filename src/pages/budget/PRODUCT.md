# Product

<!-- impeccable:product-schema 1 -->

Scope: the project budgets of Kurkoos Group (`/admin/budget`, `/b/<token>`), not the public website.
Facts below come from the code and from the owner's request of 2026-12-17. Lines marked *(assumed)* were not confirmed by the owner.

## Platform

web

## Users

Kurkoos Group staff who run construction projects: on site with a phone, in the office on a computer *(assumed)*. They need to know how much money is left, what has to be paid now, and what is going wrong. Secondary: a client or partner who opens a read-only report from a link.

## Product Purpose

Every project has one budget. The system says how much is left to spend, what leaves the bank this week and this month, and where the project is expected to end. Success: a person opens it and knows what to do within seconds *(assumed)*.

## Operating Context

Hebrew, right to left. Budgets are before or including VAT, per project; payments are always shown including VAT, as they leave the bank. Invoices can arrive from the finance system. WhatsApp reminders go out before a payment.

## Capabilities and Constraints

- Sign-in with a site staff account; data in Supabase under row level security (`supabase/budget.sql`).
- Money rules live in `lib/` and are tested by `scripts/budget-control-tests.mjs`. Screens never calculate a figure of their own.
- Missing data is shown as missing, never as fine.

## Brand Commitments

- Kurkoos name and logo. Almoni for text, Heebo for digits and headings.
- The owner asked for screens like RiseUp (2026-12-17): its simplicity and structure. The colours are the group's own (later the same day): `src/styles/tokens.css`, with green only for paid or fine and red only for late or over budget. RiseUp's name, logo, illustrations and fonts are not used.
- Red means one thing: money over the budget, or a payment that is late.

## Product Principles

1. One number first; the way to it opens on demand.
2. This week, then this month, then the whole project.
3. Every problem comes with the button that solves it.
4. Professional measures stay available, one press away.
