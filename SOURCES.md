# Where the bugs come from

Every bug in `src/packs` carries a one-line comment saying where it comes from, or
`plausible: not sourced` when we could not point to a study. This file says how far each
reference was checked, so that nobody quotes more than we know.

Checked on December 10, 2026, by searching for the publication. "Exists" means the reference
was found with the same authors, year, title and journal. It does **not** mean we re-read the
full text: where a bug is attributed to a paper, the attribution is from memory of the
literature unless the last column says otherwise.

| Reference | Used for | What was checked |
|---|---|---|
| Brown, J. S. & Burton, R. R. (1978). Diagnostic models for procedural bugs in basic mathematical skills. *Cognitive Science*, 2. | The subtraction bugs (smaller-from-larger, borrow without decrementing, borrow from zero, 0 − n = n) | Exists (DOI 10.1207/s15516709cog0202_4). The names of the individual bugs were not re-read in the paper |
| Resnick, L. B., Nesher, P., Leonard, F., Magone, M., Omanson, S. & Peled, I. (1989). Conceptual bases of arithmetic errors: the case of decimal fractions. *Journal for Research in Mathematics Education*, 20(1), 8–27. | Comparing decimals: "longer is larger" (whole-number rule) and "shorter is larger" (fraction rule) | Exists. Summaries by later papers confirm both rules and their names |
| Ni, Y. & Zhou, Y.-D. (2005). Teaching and learning fraction and rational numbers: the origins and implications of whole number bias. *Educational Psychologist*, 40, 27–52. | Comparing fractions: the bigger denominator wins | Exists. Later papers cite it as the source of the term "whole number bias" |
| Hiebert, J. & Wearne, D. (1985). A model of students' decimal computation procedures. *Cognition and Instruction*, 2, 175–205. | Decimals lined up on the right; decimal places counted as in addition | Exists. The two specific procedures were not re-read in the paper |
| Tirosh, D. (2000). Enhancing prospective teachers' knowledge of children's conceptions: the case of division of fractions. *Journal for Research in Mathematics Education*, 31(1), 5–25. | Dividing fractions without inverting; inverting the wrong fraction | Exists. The search did **not** confirm that the paper names these two errors |
| Siegler, R. S., Thompson, C. A. & Schneider, M. (2011). An integrated theory of whole number and fractions development. *Cognitive Psychology*, 62, 273–296. | Fractions: operating on tops and bottoms separately; keeping the common bottom when multiplying | Exists. One review describes the paper as about estimating magnitudes, so the attribution of these two errors to it is **not confirmed** |

Not checked yet (cited from memory in the code): Sackur-Grisvard & Léonard (1985); Stacey &
Steinle (1998); Stafylidou & Vosniadou (2004); Behr, Wachsmuth, Post & Lesh (1984); Woodward &
Byrd (1983); Wilkening (1979); Richards (1971); Dulay & Burt (1974); Bailey, Madden & Krashen
(1974); Dulay, Burt & Krashen (1982).

Upper secondary (30 bugs, added December 11, 2026): none of them cites a study we have checked.
About half are marked `plausible`. Several in maths are marked `standard misconception`, which
here means "commonly described by teachers and textbooks" (the freshman's dream, a negative
exponent read as a negative number, counting zeros in scientific notation) and nothing more. The
ones in the two English skills lean on Richards (1971) and Dulay, Burt & Krashen (1982), which
are in the unchecked list above.

No rule, text or number in this project was copied from another collection of misconceptions:
the rules were written for Errata from descriptions in the teaching literature.
