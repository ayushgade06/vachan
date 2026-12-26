# Accuracy

Run on 26 December 2026 with `npm run accuracy`. The raw counts are in [accuracy.json](accuracy.json), and the app shows them at `/accuracy`.

**Recordings.** FLEURS test set, Hindi and Marathi: real people reading sentences. The matching rules were tuned on the dev set, and the numbers here come from the test set.

**How mistakes were made.** For "skipped", "changed" and "scanning mistake", the recording is untouched and the page text was altered. This tests matching, not whether recognition hears a real slip. The last block does test that, with a computer voice that really says the wrong thing.

| Test | Hindi | Marathi |
|---|---:|---:|
| Correct words left unmarked | 1053/1084 (97.1%) | 582/624 (93.3%) |
| Skipped word marked | 42/42 | 34/34 |
| Changed word marked | 42/42 | 34/34 |
| Scanning mistake marked | 37/37 | 31/31 |
| **With noise added (10 dB)** | | |
| Correct words left unmarked | 369/381 (96.9%) | 201/224 (89.7%) |
| Skipped word marked | 14/14 | 12/12 |
| Changed word marked | 14/14 | 12/12 |
| Scanning mistake marked | 12/12 | 9/9 |
| **Slips really spoken, by a computer voice** | | |
| Different word marked | 6/6 | 6/6 |
| Similar-sounding word marked | 5/6 | 6/6 |
| Skipped word marked | 4/4 | 4/4 |

## Against the goals set before building

| Goal | Hindi | Marathi |
|---|---|---|
| Skipped words: 90% | met | met |
| Wrong words: 85% | met, on altered pages | met, on altered pages |
| At most 3 false marks in 100 words | met (2.9) | **missed (6.7)** |

## Limits

- "Marked" means the word got a mark. The *kind* of mark can be wrong: a changed word is often labelled as a likely scanning mistake. The reader decides.
- The samples are small. 42 of 42 does not mean it never misses.
- No measurements with real voices exist for the other eight languages, for children, or for phones in noisy rooms.
- Played through a laptop's speakers into its own microphone (computer voice, one Hindi page of 82 words, two runs), both planted mistakes were found each time, with three and two false marks. A third run was discarded because headphones were connected and the microphone could not hear the voice.
- Document AI against proofread text: Hindi 2 of 276 words differed on one page and 7 of 304 on another, Marathi 11 of 240, Kannada 7 of 167.
