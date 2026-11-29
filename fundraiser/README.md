# Wildcats JV calendar fundraiser

A pick-a-date fundraiser site for the West Lake Middle School Wildcats JV baseball team.

- Every player has a 31-day calendar. Day 1 costs $1, Day 31 costs $31, and a full calendar raises $496.
- A supporter taps the dates they want, types their name, and Venmo opens with the amount and a note already filled in. The money goes straight to that player's family.
- Claimed dates are saved in a Google Sheet that the coach and parents can see. Each date can only be claimed once.

Files:

| File | What it is |
|---|---|
| `index.html` | The website. It's a single file with no build step. |
| `google-apps-script/Code.gs` | The small program that connects the website to the Google Sheet. |

Until the site is connected to a Google Sheet, it runs as a **preview** with sample dates, and anything claimed is saved only in that browser.

---

## Setup (about 20 minutes, one time)

### 1. Add the script to the Google Sheet

The sheet **Wildcats JV Calendar Fundraiser** is already set up in Google Drive with three tabs: **Players**, **Claims** and **Totals**. (To start over from a blank sheet instead, go to [sheets.new](https://sheets.new), do the steps below, then pick **setup** in the function menu and click **Run**. That creates the three tabs.)

1. Open the sheet and click **Extensions → Apps Script**.
2. Delete the code that's there, paste in everything from `google-apps-script/Code.gs`, and click **Save** (the disk icon).

### 2. Add each family's Venmo

In the **Players** tab, fill in column C with each parent's Venmo username, without the @. Brothers can share the same username.

- A player with no Venmo username shows **Opens soon** on the site, and nobody can claim their dates yet.
- To change how a name appears on the site, edit column B.
- Don't change column A, the player ID. It's part of each player's share link (for example `…/#tobin-w`).

### 3. Turn on the web app

1. In Apps Script, click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as** to **Me**, and **Who has access** to **Anyone**.
4. Click **Deploy**. Google asks for permission: click **Authorize access**, choose your account, then **Advanced → Go to (project name) (unsafe) → Allow**. The "unsafe" warning appears because you wrote the script yourself and Google hasn't reviewed it. The script can only touch this one spreadsheet.
5. Copy the **Web app URL**. It ends in `/exec`.

To check it, open that URL in a private or incognito window. You should see text that starts with `{"ok":true`.

### 4. Connect the website

Open `index.html`, find `scriptUrl: ""` near the top, and paste the URL between the quotes:

```js
scriptUrl: "https://script.google.com/macros/s/XXXXXXXX/exec",
```

### 5. Publish the site (free, with GitHub Pages)

1. On GitHub, open the repository's **Settings → Pages**.
2. Under **Build and deployment**, set Source to **Deploy from a branch**.
3. Pick the branch this folder is on, set the folder to **/ (root)**, and click **Save**.
4. After a minute or two the site is live at:
   **https://jarodclay.github.io/pack-boys/fundraiser/**

Each player's own link is that address plus `#` and their player ID, for example
`https://jarodclay.github.io/pack-boys/fundraiser/#tobin-w`.
Every player page has **Copy link**, **Text it** and a **QR code** for sharing.

---

## Running the fundraiser

- **See who gave:** the **Claims** tab has one row per date, with the donor's name.
- **Mark payments:** tick **Paid?** when the Venmo payment arrives. The **Totals** tab shows pledged, paid and still owed for each player and for the team.
- **Someone claimed but never paid:** delete their row in **Claims**. That date opens up again on the site.
- **Bonus gifts:** the four boxes after Day 31 ($25, $50, $100 and any amount) can be given any number of times. Each one shows up in **Claims** as a row with **Bonus** in the Day column, and it counts toward the player's pledged total.
- **Cash or check gift:** add a row to **Claims** yourself with the player ID (column B), day (column D), amount (column E, same as the day) and name (column F). For a cash bonus, type **Bonus** in the Day column and the amount in column E.
- **Donor names** stay in the sheet. The website doesn't show them.
- **Changing the script later:** after pasting new code, use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. This keeps the same URL.

## Instagram and Facebook graphics

The `social/` folder has ready-to-post graphics. Every one shows the calendar and a QR code that opens the right page.

| File | Size | Use it for |
|---|---|---|
| `team-square.jpg` | 1080 × 1080 | Instagram or Facebook post for the whole team |
| `team-story.jpg` | 1080 × 1920 | Instagram or Facebook story for the whole team |
| `team-facebook.jpg` | 1200 × 630 | Wide Facebook post. It's also the picture that shows when the link is shared. |
| `<player-id>-square.jpg` | 1080 × 1080 | A player's own post, for example `tobin-w-square.jpg` |
| `<player-id>-story.jpg` | 1080 × 1920 | A player's own story |

Families can also download their player's graphics from the **Share** box on the player's page, and the team graphics from the bottom of the main page.

If the roster or names change, update `ROSTER` in `social/_make/render.js` and run `node render.js` in that folder (it needs Node and Playwright), or ask Claude to regenerate them.

## Good to know

- A claimed date isn't proof of payment. The site asks people to pay on Venmo right away, but parents should still check the Paid column against Venmo.
- Venmo links open the Venmo app with the amount and note filled in on phones. On a computer they open the family's Venmo page, and the site also shows the username, amount and note to copy.
- The site asks search engines not to list it, but anyone with the link can see the player names, donor names and Venmo usernames.
- Check with the school or booster club that money is allowed to go directly to families before you share the link.
