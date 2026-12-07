# Wortkniff Feature Guide

This is the human-readable reference for current player-facing behavior. Keep it aligned with the app whenever games, rules, word lengths, difficulty, progression, or other user-facing features change.

## Product at a glance

Wortkniff is an offline-first German word-game app. It provides short daily puzzles and free follow-up rounds without accounts or required network access. Progress, hint balance, and personal statistics stay on the device.

Home features the Tageskniffe above compact game previews. Statistics highlight the lifetime summary above grouped details; Silbenmix presents solution reveal as a secondary action.

Game screens use one of nine randomly selected, muted video loops on devices and simulators. Store screenshots use a static background.
Individual action and keyboard controls use lightly translucent surfaces over moving videos. Wabenwort uses a dark video overlay and soft gradients behind light text.
A dismissible Home announcement introduces the new nature backgrounds.
Settings lets players choose nature videos, classic videos, or a static game background. The choice applies when a game next opens and stays on the device.
Anagramm, Silbenmix, Wortkasten, Wortleiter, Mini-Kreuzwort, and Wortsuche also use darkened video and softly shaded text where content sits directly over the video.
Wortkasten presents its word-length and edge-switching rules in the help modal rather than in gameplay.

Mini-Kreuzwort and Wortsuche are beta games hidden by default. The Settings switch “Beta-Spiele anzeigen” reveals their home cards and game-specific statistics. The choice stays on the device; hiding the games does not delete progress or statistics.

## Puzzle selection and word difficulty

- A round is restored when it is still in progress; otherwise opening a game selects a new curated puzzle.
- New installations get five introductory free rounds across all games. Worttreffer uses four or five letters; Wortcode, Formwort, and Anagramm use five; Silbenmix uses three words; Wortkasten selects easy boards. Games without a suitable existing easy variant keep their normal selection but still count. Daily and archive puzzles are unchanged and do not count; resuming a round does not count again.
- The active word-vocabulary setting applies to target selection in supported games:
  - **Klassisch:** familiar base forms; verbs are infinitives and nouns are singular.
  - **Erweitert:** Klassisch plus plurals and conjugated verbs.
  - **Hart:** Erweitert plus participles, subjunctive forms, imperatives, and inflected adjectives. Genitive-only forms are never targets.
- Settings presents these as one choice. Changes apply to the next free round; fixed Tageskniffe remain unchanged.
- Core targets use static German word lists and SUBTLEX-DE frequency tiers. English-only and ambiguous German/English matches are blocked unless a developer explicitly restores them; this also applies to Wabenwort's curated words and hints. The classic pool uses a Zipf-frequency threshold of 2.9 for five- to eight-letter words and 2.2 for four-letter words so Wortleiter stays connected.
- Editorial target exclusions remove unsuitable English terms and laughter from solution pools while preserving valid guess entries. Published Tageskniffe keep their original answers.
- Insults, racial and ableist slurs, and crass vulgarism are removed from every game's word data by a central content-policy blocklist (`apps/mobile/scripts/data/word-blocklist.tsv`), applied at import time across targets and allowed guesses. Identity terms (e.g. schwul, lesbe, trans) and legitimate everyday vocabulary are intentionally kept.
- The current Biologie word pack exists in the content pipeline, but is not yet presented as an active player option.

## Game modes

| Game | Target and difficulty | Round rules |
| --- | --- | --- |
| **Anagramm** | New rounds use five-letter words (5%), six (40%), seven (35%), or eight (20%); five is easy, six and seven medium, eight hard. | Reorder the scrambled tiles shown in a circle into a valid German word. Drag or tap tiles into the answer row; placed movable tiles can be reordered. Each tile may be used once; five wrong complete attempts lose the round. Valid alternatives with the same letters also count and are shown as the solved word. |
| **Dazwischen** | Curated five-letter target words. No separate difficulty label. | Enter valid five-letter German words to narrow the target alphabetically. The keyboard shows all letters that can fall within the open bounds, regardless of dictionary matches. Each guess says whether the target comes before or after it. There is no guess limit. |
| **Galgenwort** | Curated four- to seven-letter words. Eight wrong letters are allowed. | Guess letters from the target word. Correct letters reveal every matching position; each wrong letter uses one of eight mistakes. |
| **Formwort** | Five letters / 6 guesses, six / 7, seven / 8. | Shapes show the letter pattern before guessing: equal shapes share a letter, different shapes use different letters. After a guess, green is exact position, yellow exists elsewhere, gray is absent. |
| **Worttreffer** | Four letters / 5 guesses, five / 6, six / 7, seven / 8. Four-, five-, six-, and seven-letter targets are weighted 15%, 40%, 30%, and 15%. | Wordle-style color feedback: green exact, yellow elsewhere, gray absent. |
| **Wortschmelze** | Fixed eight-letter merged answer; 6 guesses. | Combine two five-letter German words that overlap by two letters. Example: WALZE + ZEBRA becomes WALZEBRA. Color feedback follows Worttreffer. |
| **Wortkasten** | Statically generated boards with twelve unique edge letters and an optimal known solution. Ring board with 12 tappable tiles; no character keyboard. | Form a chain from German dictionary words with at least four letters. Consecutive letters may never come from the same edge; each next word starts with the previous word's last letter. Every board validates against the full static four- to twelve-letter dictionary, not a board-specific shortlist. Cover all twelve letters to win. A still-running round is restored on reopen; a finished free-play round draws a fresh board. Freshness works on the board's twelve-letter set: a set from the last ten rounds is never drawn again, and the pool holds 720 boards with 720 distinct letter sets. |
| **Wabenwort** | Seven puzzle letters; accepted words have four to twelve letters. | Form words from the honeycomb, always including the center letter. Letters may repeat. Longer words score more and pangrams use all seven letters. Each puzzle defines Bronze, Silber, and Gold thresholds; Gold completes the round. The generated pool contains up to 720 puzzles. |
| **Silbenmix** | New rounds use three words / 10–12 syllables (35%), four / 12–15 (35%), or five / 15–18 (30%). Word lengths always vary; four- and five-word mixes include at least one word with four or more syllables. | Drag or tap mixed syllables into a word row, reorder them there, then check the word. Dragging a selected syllable back into the pool removes it. Correct words consume their tiles; complete every word to win. Start-syllable and pair hints mark tiles, while a word hint reveals one missing word and still lets the remaining words continue. |
| **Wortleiter** | Familiar four-letter start/target pairs with at least three different letter positions and a true shortest path of three to six steps. | Change exactly one letter per accepted German word until reaching the target. A word cannot repeat in the same ladder; detours are allowed without a move limit. The same accepted dictionary determines valid moves, hints, and the shortest route. At round end, compare the played ladder (or a revealed continuation) with one optimal route. |
| **Wortcode** | Five letters / 7 guesses / easy, six / 8 / medium, seven / 9 / hard. | Mastermind-style counts show exact matches, letters found in another position, and absent letters, without revealing their positions. Fully absent or fully misplaced guesses are marked automatically; players can add manual letter notes. |
| **Mini-Kreuzwort** | Automatically generated grids with eight intersecting words. Not included in Tageskniffe. | Select cells or navigate clues, fill the grid, and check every word to complete it. Five incorrect checks of complete words lose the round; unlimited continued play cannot change that loss. Existing unfinished grids retain their original layout. |
| **Wortsuche** | 1,000 pre-generated 10 × 10 grids, each with eight words. New grids exclude umlauts and have at least three shared letter cells. Not included in Tageskniffe. | Find all listed words in horizontal, vertical, or diagonal directions, including backwards. Swipe across a word or tap its endpoints; a border previews straight-line swipe selections. Found words receive translucent colored highlights, while incorrect selections briefly shake and show a red border. A hint marks the start of an unfound word. |
| **Doppel** *(currently hidden from Home)* | Curated compound-word puzzles; all current entries are easy. | Find a middle word that forms a valid compound with both shown sides, for example KINDER + SPIEL + PLATZ. Hints unlock length, first letter, then a definition. |

Game instructions and result messages use concise language and reflect the configured attempt limits.

## Hints and round outcomes

- New Mini-Kreuzwort grids use three original clue variants for each of 300 classic target words, evenly split across lengths four to seven. Each eight-word grid mixes three easy, three medium and two tricky clues. They are generated ahead of time; existing unfinished grids retain their prior clues and layout. Tapping an intersection switches direction; correctly checked words turn green and their cells remain locked, including at intersections. An unfinished grid, including overtime after five errors, is restored when the game is reopened. After a result, players can return to the completed grid. Its rounds and checks are recorded locally.

- A new installation starts with **three hints**. Hints are global across games and regenerate one every 30 minutes until the balance reaches three. Development and Preview builds can select a shorter debug-only interval; Production always uses 30 minutes.
- Hint behavior is game-specific: most word games reveal a target-letter placeholder; Anagramm locks one correct unresolved position in the same green Worttreffer-style input tile and keeps it there across further attempts; Galgenwort reveals a correct letter; Wortleiter finds a next step from the current position without reusing played words (and does not spend a hint if no path exists); Wabenwort reveals a missing word; Silbenmix marks a start syllable or adjacent pair, or reveals one missing word; Doppel reveals its staged clues.
- Revealing a solution ends the official free-play round without a win. Tageskniffe never reveal their solution, including after an official loss. Games with attempt limits allow continued play after an official loss; that later solve does not change the official loss used for streaks and win rates.

## Daily loop and progression

- Every Berlin calendar day, **Tageskniffe** presents three fixed, globally identical puzzles. Bundles published through 25 October 2026 remain Worttreffer, Formwort, and Wortcode; from 26 October 2026 onward, Worttreffer, Formwort, Wortcode, Anagramm, and Galgenwort rotate through the bundles. Easy/medium/hard word-length roles rotate daily; Wortleiter and Doppel are excluded.
- Completing all three gives one completed day and contributes to the local daily streak.
- Home, result screens, and optional notifications point players to the next unfinished Tageskniff. Moving from a result to the next Tageskniff replaces the completed game in navigation, so Back returns to Home.
- In-progress rounds, draft input, and completion state are stored locally. Home exposes a `Weiterspielen` shortcut when relevant.
- **Tageskniffe-Archiv** lists incomplete past bundles from the last 90 days. A chronological four-week calendar shows recent past, today, and locked previews of scheduled upcoming days; only past days load local progress and remain resumable. Archive rounds use the original immutable puzzle, count toward personal statistics, and do not repair or extend the current streak.
- When fixed Tageskniffe first arrive, an existing active Tageskniffe streak carries over once. No historic free-play rounds are reclassified.
- New rounds are random and avoid each game's ten most recently selected puzzles; an in-progress round still resumes unchanged.

## Onboarding, help, and feedback

- First-run onboarding introduces Worttreffer with a decorative tile preview; its start button opens a free Worttreffer round.
- Home can show one dismissible news banner after onboarding. `Mehr erfahren` opens details without dismissing the banner; a later announcement with a new ID can appear after dismissal. The current announcement introduces Mini-Kreuzwort and Wortsuche together.
- Each game opens its rules modal once for players with no local history in that game. The help button in every game header remains available afterwards.
- After a visible game result, Wortkniff asks once in its own modal whether players enjoy the app and want to rate it. If the reminder offer is shown first, the review prompt waits for a later result. The response is saved locally, including `Nein, danke`, so the result prompt appears only once. An accepted request tries the native review UI and falls back to the store review page when native review is unavailable. Settings always offers `App bewerten`, which directly opens the App Store or Play Store review page.
- Result screens support spoiler-safe sharing and lightweight difficulty feedback.
- After an OTA update downloads, a one-time snackbar offers `Neu starten`. Ignoring it leaves the current session untouched; the update becomes active after a later app launch.

## Statistics, reminders, and privacy

- Wortkasten follows the global hint wallet: a hint adds a valid next word that covers a new edge letter when available. Results show move count, time, coverage, and the known minimum. It is not part of Tageskniffe.
- Personal stats are calculated from local SQLite session and guess records. They cover outcomes, attempts, active time, streaks, per-game performance, word/letter stats, and personal records. Anagramm additionally shows played rounds, solve rate, average time, wrong attempts, hints, and longest solved word.
- Worttreffer, Anagramm, Formwort, Wortcode, Wortschmelze, and Dazwischen show a personal best after a regular win without hints improves an earlier eligible win of the same game and word length. Anagramm compares wrong guesses; the other games compare accepted guesses. Daily and archive retries, ambiguous historical sessions, ties, and the first comparable win do not trigger a record. Archive continuations with multiple recorded sessions are conservatively excluded.
- The statistics screen lists the best eligible result for each supported game and word length, including a first eligible win as the baseline. It uses the same eligibility rules as the result message.
- New personal bests and first-time achievements appear in a compact, animated card in the result screen; personal bests compare the new value with the previous one.
- A hint-free Wortleiter win on the shortest path and a hint-free Wortkasten win using its minimum number of words unlock personal achievements. The first qualifying result is celebrated, and unlocked achievements appear in statistics. Historical rounds count only when the recorded data proves the achievement.
- Galgenwort tracks the fewest wrong letters by word length for hint-free wins, using explicitly recorded result metadata; older rounds without that metadata are excluded. A hint-free Wabenwort Gold win with a found pangram and a hint-free Silbenmix win with five words unlock personal achievements. Existing raw guesses count only when they prove the relevant condition.
- Guess words, solutions, and other personal gameplay content never leave the device through analytics.
- Optional daily and unfinished-Tageskniffe reminders are local notifications. A separate `Hinweise wieder voll` setting controls the reminder when the three-hint wallet has regenerated. A one-time result-screen offer lets players activate the daily reminder; declining or leaving it alone never prompts again. Permission is requested only after accepting that offer or enabling a reminder in Settings, not during startup. The app remains playable without permission or network access.
- When notification permission is denied, Settings explains the issue and offers a link to system settings. The evening reminder depends on the daily reminder.
- Development and Preview builds provide an isolated Settings debug menu for daily, unfinished-day, and full-hint-wallet notification tests. It is absent from Production.
# Web prototype

An isolated React Native Web prototype offers five-letter Worttreffer with six attempts, a text input, and a small test vocabulary. It does not save progress or collect statistics. Run `yarn web:prototype` from `apps/mobile`.
