# ZENG: project status

Updated 22 Dec 2026. Stack: React Native, Expo SDK 58, TypeScript, Expo Router, expo-sqlite, Drizzle ORM.

## Done
- Stage 1: skeleton, local SQLite database with migrations, offline release (no INTERNET permission).
- Stages 2 and 3: decks, cards, picture and audio attachments, card flip.
- Update "Cards and Notes" (22 Dec 2026): Cards / Decks / Notes, Front and Back, ZNote folders with text and voice notes.
- Update "Fixes and study mechanics" (23 Dec 2026):
  - ZENG picture is now the app icon; the app background is plain dark grey (no wallpaper).
  - Screens have solid backgrounds, which removes the see-through overlap while opening editors.
  - Notes: text notes were written without waiting for the write to finish; fixed. Notes are opened by file name, auto-saved when the screen is left, and shown only after loading. Preview is the first 5 words.
  - Notes: no title, "+" button bottom left next to the microphone, longer waveform bars, duration (00:00) on voice notes, deleting needs no confirmation.
  - Card editor: audio works like the picture (file shown with a red cross and its duration, "Choose another file"); Deck selector and green Save removed.
  - Decks: tap "Decks" at the top left to switch to Choose mode, tap a deck to study it; the choice is saved and the app opens in Cards. "Add to Cards" button removed.
  - Cards: one deck at a time, no horizontal swipes. Swipe up or "↑ Know": card returns after 5 other cards; swipe down or "↓ Don't know": after 2. Reverse switch swaps Front and Back. Speaker icon bottom left when the card has audio. Larger text.
  - Queue algorithm (`src/domain/queue.ts`) tested on long runs: no card is lost or duplicated and none waits for ever.
- Update "Fixes" (23 Dec 2026):
  - Notes: an edited note is written to a new file, read back, and only then the old file is removed (the edited note moves to the top). Audio and Text buttons swapped (microphone left, "+" right). Text field has a fixed height and scrolls inside, so Save is always visible.
  - Audio length is measured once per file and stored in the database; quick taps on the speaker are ignored for 250 ms.
  - Decks: no header; a large green circle on every deck marks the deck for study (no jump to Cards); tapping the rest of the row opens the deck; deleting a deck needs no confirmation.
  - Cards: each card is a new component with its own fade-in and slide-out, gestures are locked during the animation, answers are saved in order; the flip no longer uses 3D rotation (pictures went blank on Android with it).
  - Cards: speaker only on the back side, right corner; Know / Don't know are plain labels; 300 characters per side; photo on both sides with soft top and bottom edges; back side is darker than the front; the navy text panel was replaced by light card surfaces to make this possible.
  - Card editor: caption under "Audio file" about how audio follows the back side.
- `npm run typecheck` and `npm test` pass (9 tests).

## Not done
- Real starter content, import, export, full backup, schedule, statistics, reminders.

## Known limits
- Not run on a phone yet. Riskiest parts: the notes folder picker, voice recording, audio length detection.
- "Card" in the Choose spec is read as a deck: the chosen deck's cards are studied.
- With many waiting cards a card may return later than 5 (or 2) cards, never earlier; otherwise cards at the back would never appear.
- Voice notes are AAC in `.m4a` (mono, 16 kHz, 24 kbps), not Opus/WebM: the Android recorder has no Opus encoder.
- Old installs keep their old example deck.
- No text-to-speech.

## Building the APK
No local setup needed: the workflow `.github/workflows/build-apk.yml` builds the APK on GitHub (artifact `zeng-apk`). The build has not been confirmed yet: the sandbox used to write this project cannot reach the Android SDK or Maven.
