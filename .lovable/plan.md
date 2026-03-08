

## Fix VAT Deadline Dates — Discrepancies Found

### What the government website says vs. what we generate

**Issue 1 — Quarterly VAT: wrong day (20th instead of 25th)**

The code generates quarterly VAT deadlines on the **20th** of the month following the quarter. The official Belgian government calendar shows the deadline is the **25th** (or next business day):

| Quarter | Our code | Official |
|---------|----------|----------|
| Q1 2026 | Apr 20 | Apr 27 (25th is Saturday → Monday) |
| Q2 2026 | Jul 20 | Jul 25 |
| Q3 2026 | Oct 20 | Oct 25 |
| Q4 2026 | Jan 20, 2027 | Jan 25, 2027 |

**Issue 2 — Monthly VAT: no weekend/holiday adjustment**

Monthly deadlines are due by the 20th, which is correct. But when the 20th falls on a weekend or holiday, Belgium shifts to the next business day:

| Period | Our code | Official |
|--------|----------|----------|
| May 2026 | Jun 20 | Jun 22 (20th is Saturday → Monday) |
| Aug 2026 | Sep 20 | Sep 21 (20th is Sunday → Monday) |
| Nov 2026 | Dec 20 | Dec 21 (20th is Sunday → Monday) |

### Plan

**File: `src/hooks/useBelgianDeadlines.ts`**

1. **Fix quarterly VAT due day** from 20 → 25
2. **Add a `nextBusinessDay(date)` helper** that shifts Saturday → Monday, Sunday → Monday
3. **Apply `nextBusinessDay` to both monthly (20th) and quarterly (25th) due dates** so generated deadlines match official calendar
4. **Update descriptions** to say "25th" for quarterly instead of "20th"

This is a simple logic fix — no database or UI changes needed.

