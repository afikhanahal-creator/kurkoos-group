# Document understanding ("הבנת המסמך")

The system collects documents. It does not replace the accountant's books. On top of the fields it already reads (supplier,
number, date, amounts), every new reading now also explains the document: what it is, what it does to the books, its
rows, a contractor's claim broken down, what it relates to, and what a person may want to do next.

## Where it lives

| Piece | File |
|---|---|
| What the reader writes (`extraction.understanding`, a call of its own after the reading: `understandDoc()`, financial documents only; a failure never fails the reading, it leaves `extraction.understanding_error`; no DDL) | `server/finance/extract.js` (`UNDERSTANDING` / `UND_SCHEMA` + prompt), called from `readDocument()` in `pipeline.js` |
| Rules: kinds and their role in the books, the rows checked against the total, the claim arithmetic, relations, next steps, reading-time warnings | `src/pages/finance/understand.js` (pure, shared by server and screens) |
| Warnings at reading time and on every re-check (`lines_mismatch`, `line_math`, `claim_math`, all warnings, never errors) | `server/finance/pipeline.js` (`analyze`, `revalidate`) |
| The tab "הבנת המסמך" and the line above the fields | `src/pages/finance/Understanding.jsx`, `DocumentPanel.jsx`, `.fin-und*` in `finance.css` |
| Logic tests (the brief's acceptance cases) | `scripts/finance-understand-tests.mjs` (runs inside `run.mjs`, scenario UND) |
| Screen test (invoice → receipt, contractor claim, phone width) | `scripts/finance-e2e/run.mjs` → UND |

## Rules

- **Nothing is invented.** A figure that was not printed stays empty and is said to be missing. The summary is the
  reader's own words, or else it is built only from the stored fields (`factSummary`).
- **Kinds** (`KINDS`): about 40, from a tax invoice to a weighing slip. Each has a role in the books: expense, proof (a
  receipt or transfer is never a second expense), credit, claim (a bill or payment demand: owed, not a tax document),
  offer (a quote or order: not an expense), record (no money), admin. An unknown kind stays "סוג לא מזוהה", and a reading
  under 75% confidence says "סוג לא ודאי". Documents read before this change fall back to their `document_class`.
- **Rows** (`linesCheck`): they are compared with the net amount or the total, depending on what the paper says. A
  document discount or extra charges are allowed for, with a tolerance of ₪1 or 0.2%. A row without a total makes the
  check "partial" and is never filled in. A row whose quantity × price ≠ its total is marked.
- **A contractor's claim** (`claimCheck`): contract, billed before, this claim, cumulative, retention, advance deduction
  and due, as printed. The arithmetic between them is checked, never used to fill a gap. The contract balance is shown
  only when both of its figures were printed.
- **Relations** (`relationsOf`): two documents are related only on two independent signals: the supplier plus a number
  printed on one of them, or the supplier plus the same sum within 180 days. Claims of one supplier on one project form
  a series. The supplier alone never relates two documents. Two companies are never compared. Rejected, duplicate and
  archived documents are left out. Every relation shows its reasons.
- **Next steps** (`nextSteps`): suggestions with a reason. They only navigate (a field, another document, the send
  screen). Nothing approves, pays, sends or deletes by itself, and "approve" is never suggested over a mismatch or a
  claim problem.
- **Page references**: the reader records the page where it found the supplier, number, date and amounts, and the page of
  each row.

## Not done (owner decisions or later work)

- Quotes, orders, contracts and delivery notes are still not stored as documents (`fin_skipped`). Keeping them would use
  storage and change the counts, so it is the owner's decision. Their kinds and rules are ready.
- There is no highlighted area on the page, only page numbers.
- A person cannot yet confirm or reject a relation and have the decision saved. Relations are computed each time.
- Documents read before this change show the fallback summary. "קריאה מחדש" adds the deeper reading (one Claude call per
  document).
- No dashboard counts for understanding yet. If added, they go through `queues.js` and the CONSIST scenario.

## Why a separate call (2026-12-09)

Inside the reading schema the understanding broke every reading in production: first "too many parameters with union
types" (the API allows 16 nullable parameters; it had 26), then "the compiled grammar is too large" (87 leaf fields).
Now the reading schema is the one that worked before (51 fields, 7 nullable), the understanding has its own (36 fields,
numbers as strings turned back by `asNumbers()`), and both limits are tests (`finance-understand-tests.mjs`) and are
enforced by the fake Claude of the e2e test (`fakes.mjs`: > 16 unions or > 70 leaf fields → 400).
