# Gaadi Desk (demo)

Hidden demo page for travel agencies, kept here until it gets its own repo.
Open: `/agency-demo/` (not linked from the site, `noindex`, blocked in robots.txt).

- **Aaj**: expired / expiring vehicle papers, upcoming trips, money to collect.
- **Gaadiyan**: vehicles with fitness, insurance, permit, road tax, PUC, AITP dates and colour-coded status.
- **Kiraya nikaalein**: trip quote = diesel + driver bhatta + toll + other-state tax/permit + margin.
  "Raasta aur doori nikaalein" uses free OpenStreetMap services (car route + ~7% for buses), or the
  heavy-vehicle route from OpenRouteService if a free key is added in Settings.
  All-India permit skips other states' tax; a single-state permit adds them.
- **Bookings**, **Hisaab** (mila / lena / dena).
- **Bolkar ya likhkar**: type or speak a Hinglish note (Hindi speech in Devanagari works too):
  "Kal Ramesh ji Varanasi se Ayodhya, 2 din, 45 seat, 20 hazar" → booking;
  "UP65 AB 1234 ka fitness 12 march tak" → reminder; "Sharma ji ne 5000 advance diya" → ledger.
- Reminders and quotes can be sent on WhatsApp (share link, no API needed).

Data stays in the browser (localStorage). Toll and state-tax figures are editable estimates.

**For the paid version**: Mappls/HERE for bus routes with real toll prices on the route, a Vahan data
API for vehicle papers by number, WhatsApp Business API for automatic reminders, a database + login,
and an LLM for free-form notes.

Tests: `node --test logic.test.mjs`
