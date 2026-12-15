# B2B Pricing — eBay Research Clipper (Microsoft Edge)

## Load Unpacked in Microsoft Edge
1. Open Microsoft Edge and go to `edge://extensions/`.
2. Enable **Developer mode** (toggle on the left sidebar).
3. Click **Load unpacked** and select this folder:
   `pricing/edge-extension`
4. Click the puzzle icon in Edge's toolbar and click the **eye icon** next to **B2B Pricing — eBay Research Clipper (Edge)** to pin it to your toolbar.

## Usage
1. Open **eBay Seller Hub -> Product Research** (`https://www.ebay.com/sh/research`) and search for a model.
2. Click the teal **$** icon in the Edge toolbar.
3. Verify/edit the scraped numbers (switching between Sold & Active tabs for the same search automatically merges both sets of metrics).
4. Choose your workflow:
   - **Copy for Pricing App (JSON)** -> `Ctrl+V` into the Pricing Grid's **Paste Research** bar.
   - **Copy Row (TSV)** -> `Ctrl+V` into Excel, Google Sheets, or the Paste Bar.
   - **Send to XAMPP** -> pushes directly into your local SQLite `market_research` table via the background service worker (click the `⚙` gear icon in the popup header to customize your local XAMPP URL).
