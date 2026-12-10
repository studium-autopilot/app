# Learning (`packages/core/src/learning`, `packages/core/src/studyPlan`)

Flashcards with FSRS-6 and the study plan with "Heute", as plain functions over typed rows. Times are instants (ms) for events
and Berlin learning days or `IsoDate`s for everything day-based. What each function does is in its file's header comment; this
doc keeps what a student is promised, the rules the code must hold and why the non-obvious choices were made.

## Flashcards

### Decks, notes, cards
- Daily limits count per module: a module's decks are its sub-decks and share its limits; a deck without module counts on its
  own (`limitKey`).
- Card ids derive from the note id (`cardsOfNote`), and editing a note keeps its id, so its cards keep their history. Note ids
  have the plugin's form (`k` + 6 of `[0-9a-z]`), so the plugin's decks and logs keep theirs.

### Card text (`parseCardText`)
The plugin's deck syntax (forms in `parseText.ts`), so existing decks import unchanged.
- Nothing is dropped silently: every line that yields no card, a line merged into the answer above and a separator without
  spaces are reported, and the import preview shows them.
- Callouts, tables, HTML and `%%` comments are plain text. A separator needs a space or the line edge on one side and four or
  more colons are text, so `std::vector` stays text; the only note id is a trailing ` ^k1a2b3c`, so `10 ^2` stays text.
- Cloze gaps come from one linear scan (`cloze.ts`), no regex: the regex it replaced backtracked for seconds on unclosed gaps
  and froze the import preview.

### Decks an AI assistant sends (`readSentDeck`)
The connector's `send_flashcards` reads the assistant's text with `readSentDeck`; the app later imports exactly the notes it
returns, as a new deck, without parsing again.
- The byte and line caps (`SENT_DECK_CAPS`) hold on the text as sent, before anything is parsed. Line numbers always count in
  the text as sent, also when one outer fence round the whole deck is unwrapped (assistants often send one).
- **Nothing is taken when a line is lost**: a line that yields no card (the parser's warnings, plus what it skips without a word:
  other code fences, front matter, a cloze of only `c0` gaps) makes the result `linesLost` with every lost and kept line.
- **Misread lines** count as lost too: a gap opening no `}}` closes (`unclosedCloze`), and a line that reads as a card of its own
  but which the block's note swallows whole (`mixedBlock`; the cases in `sentDeck.ts`). Importieren keeps reading such lines
  without a warning; a sent deck is refused instead, so the assistant can fix its text. A blank line between
  them fixes it, or backticks round a line meant as text.
- **One card per line** (`cardPerLine`), as the tool tells an assistant: a note of several lines that loses a line, in which
  every line read alone is one card that loses nothing, becomes one note per line, as if blank lines stood between them. Only a
  note that loses a line is split, so every text taken before the rule reads the same (`sentDeckEquivalence.test.ts` checks
  16,000 seeded texts against the reader before it): two one-line clozes without a `::` line between them stay one cloze note,
  as Importieren reads them. Importieren doesn't split.
- **No ids**: every note's id is null (a `^k…` in the text is dropped), so a stranger's text can never update a note the
  student has.
- Plain card text only: a TSV text reads as lost lines.

### TSV import (`parseTsv`)
Anki "Notes in Plain Text" and Quizlet exports. A quote that no closing quote ends is text (Quizlet writes such fields). Images
and `[sound:]` are dropped and reported (`mediaDropped`). The Anki guid becomes the note's `sourceKey`, so importing the same
export again updates notes instead of duplicating them.

### Import merge (`planImport`)
An import shows its plan (added, updated, unchanged, and the parser's warnings) as a preview before anything is written, and
the app applies it in one transaction. A matched note is updated in place and keeps its id, so its cards keep their history.
**Existing notes the import doesn't contain are never deleted.** A card an update removes (reversed → basic, a cloze number
gone) keeps its history in the log, and it returns if the card does.

### Scheduling
- **FSRS-6** (`fsrs.ts`): ts-fsrs's formulas and its 21 default parameters, re-implemented, without a 0.1 floor on initial
  stability. `fsrs.test.ts` compares memory states, the forgetting curve, base intervals, fuzz ranges and simulated reviews with
  ts-fsrs's FSRS-6 model, bit for bit, so switching libraries would not reschedule anyone silently. The weights and fuzz are
  fixed; the student can't change them.
- Learning steps, the Hard/Good/Easy ordering and the fuzz ranges are Anki's (`scheduler.ts`, `fuzz.ts`). The fuzz factor is
  seeded with the card id and its reps, so every device computes the same interval. An interval longer than the time since the
  last review is never fuzzed to that time or below.
- **Leeches** are marked, never suspended automatically.
- **Learning days** start at `dayStartHour` Berlin time; a DST change never changes the count.

### Learnt and the check (`stage.ts`, `check.ts`)
A deck is learnt over days to weeks, and then checked now and then for what was forgotten (Philip, 05.12.).
- **Learnt** is a card's, worked out from its state, never stored: a review card with FSRS stability of at least 21 days (three
  weeks after its last rating still recalled with 90 %). A deck is learnt when every active card is; the deck rows say "gelernt"
  or "12 von 40 gelernt". Answered Good each time, a card is learnt after its second review (days 0, 2, 9); after a lapse in
  about three to four weeks.
- **Until then, at most a week between reviews** (`reviewDay`), however long FSRS's interval: a deck being learnt is seen
  weekly, not left alone for eleven days after its first review. The scheduler's state stays FSRS's, so the log replays to the
  same states on every app version; an early review is one FSRS models (a shorter elapsed time). Rejected: a cap inside the
  scheduler, which would reschedule every stored log and set devices on different versions apart.
- **Learnt cards leave Lernen** for good: no due day, no forecast. Only **Abfragen** brings them, for all decks, one module or
  one deck: a round of 20, the lowest recall chance first, skipping cards rated or buried today, so a second check the same day
  goes on where the first stopped. Its two answers are ratings: Gewusst = Good, Vergessen = Again.
- **A forgotten card falls back alone**: Again lapses it into its relearning steps, so it is in Lernen at once and its deck is
  learning until it is learnt again. Rejected: dropping the whole deck, which would bring back every card the student still
  knows; and checking only fully learnt decks, which would leave a deck's other cards unchecked for weeks after one lapse.
- Since nothing brings a learnt card back by itself, Karteikarten says how many are **wackelig** (recall below 90 %), so the
  student sees when a check is worth it.
- Both thresholds are fixed, like the weights: they define what "learnt" means, not a taste.

### Options (`options.ts`)
As in Anki's deck options, one set for all decks, plus a daily goal Anki doesn't have. A change applies from then on, as in
Anki without "reschedule": the row keeps every version with the time it took effect, and each event is scheduled with the
version of its time (`optionsAt`), live and in a replay, so no cached state moves when an option changes. Today's plan and the
rating buttons use the newest version.

### Event log
- The log is the source of truth; events are never deleted (an undo is a tombstone naming its target, and can't itself be
  undone). Each device appends only its own events. An id's random tag keeps two devices that share an id apart
  (docs/sync.md › One id on two devices).
- Times come from a hybrid logical clock (`clock.ts`). Foreign times count at most 10 minutes ahead, so a phone set days ahead
  can't shift everyone's due dates.
- All devices order events the same way (`compareEvents`) and drop duplicate ids, so every device computes the same states.
- Events from other devices' files are checked (`decodeEvent`) before they are stored.

### Caches and replay
`card_state` and `review_log` are caches of the log. `applyCardEvent` is the one step for a live action and a replay, so they
agree. Since every event concerns one card (an undo the card of its target), replaying the cards new events touch gives the
states a full replay would, in any arrival order; undo, import and sync rely on that. A full replay is cheap enough to run
after an Obsidian import or an options change (20,000 events about 110 ms in Node).

### Day plan (`dayPlan`)
- Today's counts come from the whole collection, never only from the cards in scope: a module that had its 20 new cards today
  offers none in any sub-deck.
- Random orders (due cards per day, new cards when not in deck order) are seeded, so every device shows the same queue.
- Leeches are only marked, never held back. The daily goal never holds a card back either.
- Learnt cards are never due; a card not learnt yet is due on its `reviewDay` (› Learnt and the check).
- A card in its learning steps counts as done today once it leaves them, so the done count only grows as cards are finished.
- "Noch 10 neue" frees cards for that learning day only.

### Session, practice, stats
- A step on a later learning day leaves the session: it is tomorrow's, so the session never waits for it. When learning steps
  beyond the 20-minute look-ahead are pending, the session says how many come back and when, and goes on by itself then.
- **Progress counts cards, not answers** (`sessionCounts`): Nochmal keeps a card in `remaining`, so `done + remaining` stays put.
  Anki shows the cards left per queue instead; a total that grows with every Nochmal made sessions feel endless.
- The goal's checkpoint comes once, and not when the goal was reached before the session began or the student went on.
- A rating goes to the card the student sees, even if a learning step fell due while it was on screen. A refresh (sync, a new
  day, an edit or card action) keeps the session's counters and answers, and the card on screen keeps its queue while still due.
- **Practice writes nothing**: no event, no state. A check (Abfragen) writes ratings like Lernen.
- Stats: "gelernt" in the maturity bar is learnt (› Learnt and the check), "jung" a review card not learnt yet; the forecast
  counts the days Lernen brings cards, so learnt cards stay out of it.
- Stats count per deck: the plugin's table per module is not carried over, each deck shows its own numbers. The AI connector's
  snapshot carries each deck's numbers from the same result (`agentDeckStats`, docs/connector.md › Agent snapshot v1), never
  counted again, and only once the student was told it does: a link made under 1.0.0's consent sends them only after its
  one-time notice (docs/connector.md › The app side, Consent notice).
- `recallChance` is the value the scheduler feeds into the next rating, over whole learning days since the last rating, so a
  clock change never shifts it.

### Cards for the AI connector (`packages/core/src/agentCards`)
Every card's text and a summary of its stats, for the connector's card tool: the agent may read any card of any deck (K08), as a
summary, not the rating history (K20). The format is in `types.ts`, `segments.ts` and `stateTuple.ts`.
- **Text** in the app's own card syntax, so the agent can rewrite a deck and send it back.
- **Worked out on request** on the server (status, due day, recall), from the stored stats, the current time and the index's
  `dayStartHour`, so the upload changes only when the student learns or edits, not daily. Stability and difficulty keep full
  precision, so `recall` is the scheduler's.
- **Due as the deck page shows it**, never by the raw FSRS due day: a review card not learnt yet is due on its `reviewDay` (at
  most a week after its last rating), a learnt card is `scheduled` with no date, since it comes back only in a check. The index's
  `earliestDue` counts the same days, so an assistant never calls a learnt card due or dates a card weeks after the app brings it.
- A segment whose state tuple can't be a real state (a negative or fractional count, a day past 9999-12-31, a card past new
  without a due) fails to parse with the path of the first problem, so any tuple that parses derives without throwing.
- Decks the app was asked to leave out (`leaveOut`) are listed with title, module and counts only, never with cards.
- Built in one linear pass (10,000 notes and 100,000 ratings: about 60 ms in Node). Sizes measured with invented collections,
  per note: vocabulary 134 B JSON (49 B gzipped), lecture-length 529 B (175 B); the index stays under 8 KB at 10,000 lecture
  notes.
- Sealing, upload per deck, storage and the tool's pages are the connector's (docs/connector.md).

### App integration
- A rating, undo or card action is one transaction (`writeEvent`, `services/rowWrite.ts`): the event, its stamp from the
  device's one clock, and the card's state and review rows. Every event is scheduled with the options version of its time, so a
  live step and a replay agree.
- The device's one clock (`data/stamp.ts`) starts after every stamp the database holds, events included, and rows and document
  acknowledgments share it, so an event after a merged row is later than it.
- Changing an option replays nothing: cards keep their dates.
- **Sync** (docs/sync.md): events from another device's month file that the log doesn't hold yet are stored with that device as
  `source`, the cards they touch are replayed and their cached rows overwritten, and an open session plans again. A synced
  options row that schedules events already applied here differently replays every card (`replayAll`).
- Deleting a deck or a note tombstones it; its cards' history stays in the log. An import counts an id as another deck's only
  while that note is live, so importing a deleted deck again brings it back with its history. "Rückgängig" after deleting a
  note brings its cards back with their states and history, in its place, or last in the deck where a card added since holds
  that place; not at all once its deck was deleted meanwhile.
- Moving over from Obsidian (`previewObsidianImport`, core `pluginImport.ts`): several deck notes and logs at once. A deck with
  the same title and module is updated instead of added, and event ids derive from the log line, so a second run changes
  nothing, a grown or edited log adds only its new lines and the same line in two files counts once. Card keys without an id
  and unreadable lines are counted and said, not imported. Afterwards every card is replayed from the whole log. The plugin's
  options are not carried over: the import leaves the app's options as they are, which the student sets under "Lernoptionen".

### Sent decks
A deck an AI assistant sent (`services/sentDecks.ts`; the connector's side: docs/connector.md › The app side).
- From consent 4 (Philip, 25.11.2026) the app takes it on its own after a listing, only from a connection the student
  confirmed, with a record for the line atop Karteikarten in the same transaction; Rückgängig removes the deck, OK keeps it.
  Below consent 4 it waits for the student (K10).
- **Übernehmen** makes a new deck in which every note gets a fresh id, checked against every note id ever used (deleted ones
  too), so nothing the student has can be matched, updated or removed. The deck takes its own module only when the student's
  programme has it.
- A deck is imported once at most: the id is claimed before the first wait, and the deck, its notes and its id among the
  connector's done decks are one transaction, so a kill keeps all or none. An Übernehmen that fails rolls back and offers the
  deck again. **Verwerfen** only marks it done.
- A done id stays until a listing the app asked for after the deck was done doesn't name it, so neither a `DELETE` that waits
  offline (after a restart too) nor a listing that arrives late offers the deck again. The id is done in memory from the moment
  the transaction queues, so a listing heard while it writes keeps it done.

## Study plan

### Chapter lists (`kapitel.json`)
Read like every central file, by the contract in the data docs: the file is rejected only for a wrong frame or more than 60
modules; one invalid chapter or sub-chapter drops its whole module; a module and semester count once; unknown fields are
ignored; textbook links only https on
`uni-tuebingen.de` or `core-econ.org`.
- **Keys** (`keys.ts`) carry module, semester and number. The contract never changes or reuses a number within module and
  semester, and the export keeps a module whose published number now carries another number's title at its published state; so
  a corrected title keeps its key and a tick never moves to another chapter. Numbers are stable only within a semester, so the
  semester is part of the key: a retaken module starts unticked.

### Own chapter lists (`ownList.ts`, No. 16)
- One list applies per module and semester: the student's own while it is active, else the central one.
- The text is read leniently (`parseChapterText`), but Roman numerals and letters count only with a mark, so "CV erstellen"
  stays a title, and a bare number is no chapter.
- A tick stays with its chapter through renaming, reordering and renumbering: own chapters carry a fixed id that is never
  shown, and saving the text again keeps a line's id when its title is the same or it was renamed in the same place; every
  other line gets an id no earlier chapter had. Generated ids never equal a central number; a copy of a central list keeps the
  central numbers, so its ticks are the central ones.
- An own list's chapters are all there to learn (the student entered them); its minutes are the student's where given. It
  plans from the Monday of the week it was made (a copy of a central list keeps the plan start it had), or with the lectures;
  "Wo stehst du?" stays for the central lists.
- A central list that arrives for a module with an active own list is offered once. A switch either way, and deleting the own
  list, carry the ticks to the chapters of the same title; both lists keep their ticks, nothing is merged, and the number of
  ticks that found no chapter is said.
- **Suggestions** (`suggest.ts`) come only from what the device already has; nothing is fetched. One needs at least three
  chapters: fewer say nothing about the module. The PDF outline isn't read: it needs native code. Chapters are not linked to
  their slide set or session, so no lecture day comes from them.

### Ticks (`understoodShares`, `matchTicks`)
A tick that doesn't know its current key (old rows, the plugin's title-keyed ticks) finds its chapter once by key, else by the
same normalised title in the same module, never by the number alone, so a new chapter under an old number inherits nothing.
Whatever finds no chapter is returned as `lost`, so the app can say so instead of dropping it.

### Changes from an AI assistant (`understoodWrites`)
A linked assistant may tick or untick chapters and sub-chapters and set the share („Alles verstanden nach“) to 60, 70 or 80 %,
never to "from the Zielnote", which the settings sheet doesn't offer; nothing else: not the minutes, the lists, to-dos, decks or
Heute's record. The student agreed to that in the consent („Was dein Assistent im Lernplan ändern kann“, `docs/connector.md` ›
Inbox). A tick from the assistant follows the student's own rules (`understoodWrites`, the same as the chapter sheet).
- The app applies a change on its own, only from a connection the student confirmed, in the order they were sent (a change the
  app can't fetch yet holds back the newer ones).
- Each tick row and the share know when their value counts from (`user_row.effective_at`, `docs/app-data.md`): the student's
  edit from when they made it, Rückgängig too (for every key the chapter sheet's tick decides, also what already held), an
  applied change from when it was sent (likewise for every key an item decides; a chapter tick for the chapter alone), a tick
  the app moved or carried to another list from the tick's own time. The share has a time of its own: moving the minutes or
  another setting doesn't change it.
- A change leaves what the student decided after it was sent: each such key keeps the student's value. A sub-chapter untick
  rewrites the other sub-chapters only when its chapter was ticked when the change was sent; once the student wrote the chapter
  since (and the change doesn't name it), the app no longer knows what it was (a row keeps only its last value), so the untick
  takes the sub-chapter alone.
- A connection the student confirms late can bring a change older than one already applied; it never overwrites anything
  written after it was sent, and leaves an item whole when anything the item decides is newer, since the rows are linked.
- The line says „hattest du selbst geändert“ only for what the student wrote; a newer change's value stays without a word.
  Rückgängig sets back what the line showed; what a change only said (a value that already held) keeps its time.
- An assistant's tick is not "learnt today": Heute's minutes and checked rows stay as they are.
- What it changed stays undoable for 7 days or until OK (Rückgängig, `docs/screens.md` › Lernplan, Karteikarten), and only
  where a row or the share still holds the assistant's value.

### Plan (`plannedModules`, `plan`, `buildModulePlan`)
- The modules of "Dieses Semester" get a plan from every source the app knows of (plan, status, Alma timetable, ILIAS courses),
  so a new student has plans from the first day. While no exam date is published, a plan runs to the first day of the
  semester's main exam period, marked estimated. Once the exam is over, the module has no plan.
- Chapters without material (no lecture yet, no slides in ILIAS, no textbook link) stay out of Heute and never count as behind.
  The export sets `folien` only for a slide document that exists, so a chapter's slides count as there only when they are.
- There is no manual time level per chapter: "Zeit je Kapitel" weights chapters by past exams, and only from five counted
  past exams (fewer say nothing about which chapters exams ask for).
- The target leaves the rest of the time until the exam for exam preparation (`target.ts`).
- **Past weeks are fixed**: a factor set for this or a later week never moves work into weeks that are over, also when today
  is in the last week or later. Property tests (`plan.test.ts`): due dates never decrease, feasible deadlines hold, factors
  from the current week on never change earlier weeks.
- With any chapter dated by a lecture, undated chapters count as not reached until the lecture period ends;
  after it every chapter counts as reached (in the exam season an undated chapter was due on a past date without being overdue,
  review o1).
- There is no catch-up plan: Heute puts overdue work first.

### Heute (`todayCandidates`, `fillToday`)
- Chapters come by the shares the plan expects, not by due dates, so a long chapter spread over three weeks shows up each week
  with that week's part, and the list is never empty while the plan expects progress and material is there. Next week's work
  never comes; learning ahead happens on the plan or by raising today's minutes.
- The day stays put: a check ticks what the row covers or marks its to-do done, and keeps the row as it was in today's record,
  so it stays listed as done, its minutes count as spent and the list doesn't refill. Unchecking undoes both.

### Settings (`PlanSettings`, `normalizePlanSettings`)
One row `studyPlan`, read field by field: an invalid or missing field takes its default, so an old or damaged row never stops the
plan.

Today's record is a second row `planDay`: the own minutes ("Lernzeit heute") and the rows checked in Heute. It counts only on
that day, so the stepper never changes another day, and the record syncs between the student's devices. An older stored value
`dailyMinutes`, one number for every day, is read as those minutes on all seven days.

### Semester chart (`semesterChart`)
The plugin's "Semesterplan" as data (`chart.ts`); the app only draws. The overall share weights each module by its ECTS (5 when
unknown). The app draws the weeks from this one to the last exam week, with the overdue minutes of past weeks spread over this
and the next two weeks (`planWeeksModel.ts`); the lanes' positions are not drawn: each module's row counts its chapters instead.
