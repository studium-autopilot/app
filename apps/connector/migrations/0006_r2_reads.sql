-- R2's reads per UTC day, for every link together (docs/connector.md › Document text › R2's free tier): R2 bills reads past its free
-- tier and has no spending cap, so a text tool call first takes its reads here, by one statement that writes only while the day
-- stays within its cap (`text/readBudget.ts`). day: days since 1970 (UTC, D1's day); reads: those taken. Nothing about a student.
-- One row a day of two numbers, kept: what R2 read is the record the dashboard's usage is checked against.
CREATE TABLE r2_reads (
  day INTEGER PRIMARY KEY,
  reads INTEGER NOT NULL
) STRICT;
