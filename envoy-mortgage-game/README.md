# Envoy Mortgage Showdown

A quiz-show game for real estate lunch & learns. Everything lives in one file,
**`Envoy-Mortgage-Showdown.html`**. It needs no internet and nothing to install.

- Round One: 6 categories × 5 clues ($200–$1,000), 1 Daily Double
- Round Two: 6 categories × 5 clues ($400–$2,000), 2 Daily Doubles
- Final Round: one clue, with secret wagers
- The question bank has 30 categories per round with 10 clues each (two per dollar value), plus 10 Final Round clues, for 610 clues in all. Each game deals a different board.

## Running a game

1. Copy `Envoy-Mortgage-Showdown.html` to the laptop and open it in **Chrome or Edge**.
2. On the setup screen:
   - Name the teams (2 to 4) and type the players' names (commas or one per line).
   - Pick 6 categories per round, or click **Pick 6 at random**.
   - Optionally upload a logo. A dark logo on a transparent background (like Envoy's navy logo) is put on a white plate automatically so it shows up on the dark screen.
   - Colors default to Envoy navy, white and near-black. Click **Gold** next to the color pickers for the classic quiz-show gold, or **Envoy** to switch back.
3. Click **Start game**, then press **F** for full screen.

### Getting it on the TV

- **Simplest:** cast the browser tab (Chrome menu → Cast… → Cast tab) and run the game from the laptop.
- **Best:** connect the TV as a second display (HDMI or screen mirroring set to *Extend*). Drag the game window to the TV and press **F**.
  - Then click **Host screen** (on setup, or in the ☰ menu during the game) and keep that window on the laptop.
  - It shows every answer, which tile hides each Daily Double, scoring buttons, and private Final Round wager boxes.
  - The two windows stay linked even if either one is refreshed. If the pop-up is blocked, open the same file in a new window and add `#host` to the end of the address.

### Scoring

Responses must be phrased as a question ("What is escrow?"). If a team forgets, mark it wrong.
When a clue opens, a voice reads it aloud, then the 10-second clue timer starts. When a team slaps the desk, call on them and then:

| Key | What it does |
|---|---|
| **1 2 3 4** | That team got it right: add the clue's value. They pick next. |
| **Shift + 1–4** (or **Q W E R**) | That team got it wrong: subtract the value. Other teams can still try. |
| **Space** | Nobody got it: show the answer, no points. |
| **Enter** | Show the answer, then go back to the board. |
| **Esc** | Back to the board. |
| **Ctrl + Z** | Undo the last score change. |
| **T** | Restart the clue timer. |
| **V** | Read the clue aloud again. |
| **P** | Pause or restart the round clock. |
| **H** | Hide or show the host buttons on the TV. |
| **F / M / ?** | Full screen / sound on or off / help. |

Clicking works too: every team card has ✓ and ✗ buttons. The ☰ menu lets you
fix any score, change who picks next, end a round early, or skip to the Final.

- **Daily Doubles:** the team that picked it wagers up to its score, or up to the round's top value if that is higher. Only that team answers.
- **Final Round:** everyone plays. A team at $0 or less is brought up to $500, or to $100 less than the lowest team with money if that is smaller. It never goes below $100, and never above what that lowest team has. The TV announces it, and Ctrl+Z takes it back.

  | Lowest team with money | Team at $0 or less gets |
  |---|---|
  | $2,000 | $500 |
  | $400 | $300 |
  | $100 | $100 (tied) |
  | $50 | $50 (tied) |
  | No team has money | Every team gets $500 |

- Each team wagers secretly (type the wagers on the Host screen, or in the masked boxes on the TV). Start the 30-second clock, then judge each team.
- The winning team gets a congratulations screen with fireworks, the team name, and its players.

### Round clock, clue timer and voice

Click **Timers** on the setup screen's bottom bar (or ☰ → Timers & voice settings during a game) to set:

- **Clue timer** (default 10 seconds): how long teams have to buzz in.
- **Round clock** (default 8 minutes): counts down each of Round One and Round Two. It shows at the top of the board and the clue screen, and on the Host screen. Press **H** to hide it from the TV along with the other host buttons.
  - When it runs out, a chime plays and an **End Round** button appears. Finish the clue you're on, then click it to move on, even with clues left on the board.
  - **P** pauses it. The ☰ menu can pause it or add a minute.
  - Refreshing the page doesn't use up time: the clock picks up where it left off when you click Resume.
- **Read aloud:** Off, Clues, or Clues & answers. Pick the voice and speed there too, with a **Test** button.
  - **Style: Game-show host** (the default) picks a deeper male voice when the computer has one and reads at a calm, measured pace. **Standard** uses the voice as is.
  - The voice uses the computer's built-in speech, so the voices on offer depend on the computer. Edge's "Natural" voices sound the most human but need internet; the others work offline.
  - When you cast a Chrome tab to the TV, the voice may play from the laptop speakers rather than the TV. Test it in the room. An HDMI cable sends all sound to the TV.

### Four offices, four different games

- The game remembers which categories and clues were used, so **Pick 6 at random** and the Final Round picker favor ones not seen yet.
- After each game, the next game's categories are already picked from fresh ones.
- To start over, use the **Clear "used" history** link next to the round tabs on the setup screen. It appears once a game has been played.
- Games save automatically. If the page is refreshed or the laptop sleeps, reopen the file and click **Resume**.

### Printing

- **Answer key** prints the current board with all answers and Daily Doubles marked.
- **All questions** prints the whole bank.
- `QUESTION-BANK.md` has the same list for reviewing ahead of time.

## Changing the questions

**From the game (no tools needed):** on the setup screen, click **✎ Edit questions** under the categories.
Pick a round and a category, then type over any clue or response. Changes save as you type.

- An edited question gets a green bar, and **Undo my changes** puts the original back.
- A red border means a blank field. The game keeps using the original text until it's filled in.
- A warning appears if a response isn't phrased as a question.
- Edits are saved in that browser on that computer, keyed by category name, so they carry over to a newer copy of the file opened in the same browser.
- They don't travel to another computer, and clearing the browser's data erases them.

**In the source (permanent, for every copy):** the clues live in `src/`:

- `src/bank-r1.js`: Round One categories
- `src/bank-r2.js`: Round Two categories
- `src/bank-final.js`: Final Round clues

Each category needs exactly 10 clues, written as `["clue", "correct response", "optional host note"]`,
two per dollar value from easiest to hardest. After editing, rebuild the game file with Node.js:

```bash
node build.js
```

This rewrites `Envoy-Mortgage-Showdown.html` and `QUESTION-BANK.md`. It also checks the bank and
lists any category that doesn't have 10 clues.

The game code is in `src/game.js`, the look is in `src/styles.css`, and the page shell is `src/index.html`.
Fonts (Oswald and Montserrat, both under the SIL Open Font License) are embedded so the game looks the same offline.
