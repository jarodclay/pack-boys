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

### 1. Make the Google Sheet

1. Go to [sheets.new](https://sheets.new) and name the sheet **Wildcats JV Calendar Fundraiser**.
2. Click **Extensions → Apps Script**.
3. Delete the code that's there, paste in everything from `google-apps-script/Code.gs`, and click **Save** (the disk icon).
4. In the function menu at the top, pick **setup** and click **Run**.
   - Google asks for permission. Click **Review permissions**, choose your account, then **Advanced → Go to (project name) (unsafe) → Allow**. The "unsafe" warning appears because you wrote the script yourself and Google hasn't reviewed it. The script can only touch this one spreadsheet.
5. Go back to the sheet. You'll now have three tabs: **Players**, **Claims** and **Totals**.

### 2. Add each family's Venmo

In the **Players** tab, fill in column C with each parent's Venmo username, without the @. Brothers can share the same username.

- A player with no Venmo username shows **Opens soon** on the site, and nobody can claim their dates yet.
- To change how a name appears on the site, edit column B.
- Don't change column A, the player ID. It's part of each player's share link (for example `…/#tobin-w`).

### 3. Turn on the web app

1. In Apps Script, click **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as** to **Me**, and **Who has access** to **Anyone**.
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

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
- **Cash or check gift:** add a row to **Claims** yourself with the player ID (column B), day (column D), amount (column E, same as the day) and name (column F).
- **Changing the script later:** after pasting new code, use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. This keeps the same URL.

## Good to know

- A claimed date isn't proof of payment. The site asks people to pay on Venmo right away, but parents should still check the Paid column against Venmo.
- Venmo links open the Venmo app with the amount and note filled in on phones. On a computer they open the family's Venmo page, and the site also shows the username, amount and note to copy.
- The site asks search engines not to list it, but anyone with the link can see the player names, donor names and Venmo usernames.
- Check with the school or booster club that money is allowed to go directly to families before you share the link.
