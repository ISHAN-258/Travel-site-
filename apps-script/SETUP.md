# Reviews admin — setup (5 minutes, one time)

The website (`index.html`) and the admin page (`admin.html`) both talk to the
Google Sheet **"Travels review"** through this Apps Script.

1. Open the sheet **Travels review** → **Extensions → Apps Script**.
2. Delete what is in `Code.gs` and paste the whole of [`Code.gs`](Code.gs) from this folder. Save.
3. **Set the admin password** (it is not in the code, because this repo is public):
   ⚙️ **Project Settings → Script Properties → Add script property**
   - Property: `ADMIN_PASSWORD`
   - Value: your password
4. **Deploy → Manage deployments → ✏️ (edit) the existing deployment → Version: New version → Deploy.**
   Editing the existing deployment keeps the same `/exec` URL, so the site keeps working.
   (If you create a *new* deployment instead, paste its URL into `REVIEWS_URL` in `index.html`
   and `API` in `admin.html`.)
5. Open `https://tripathitravels.com/admin.html` and log in.

## What the admin page does
- **Pending** reviews are hidden from the website until you press **Approve**.
- **Reject** hides a review but keeps it in the sheet; **Delete** removes the row.
- **Edit** changes name, stars, text, date or status.
- **Add review** adds one directly (shown on the site straight away).

## Security
- The password is checked inside Apps Script, never in the browser code.
- 5 wrong passwords lock logins for 15 minutes.
- A login lasts 6 hours (or until **Log out**), and only in that browser tab.
- `admin.html` is hidden from Google (`noindex` + `robots.txt`).

Sheet columns (added automatically): Name · Rating · Text · Date · Approved · ID · Status · Submitted At.
