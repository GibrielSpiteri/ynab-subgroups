# Sub-groups for YNAB

A small browser extension by **600 Wings** that adds two things to the YNAB plan page:

- **Sub-groups**: a second layer of grouping inside your category groups, each with its own totals.
- **Goals**: a target on each main group, such as "keep fixed costs at 50–60% of take-home pay".

![A plan with sub-groups and goals, using sample numbers](docs/preview.png)

**[Read the user guide](docs/USER_GUIDE.md)** for step-by-step help with screenshots.

## Install (Brave, Chrome, Edge)

1. Download this repository (**Code → Download ZIP**) and unzip it somewhere permanent.
2. Open `brave://extensions` (or `chrome://extensions`, `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Refresh YNAB.

To update, replace the files in the same folder, click reload on the extension, and refresh YNAB. Keeping the same folder keeps your layout.

## Use

- Click a sub-group to open or close it, or its pencil to rename it.
- Drag a sub-group to reorder it or show it under another main group. Esc cancels.
- Click **Sub-groups** on the plan page to add sub-groups, sort categories into them, set goals, and save or restore your layout.
- Goals appear once you enter your monthly take-home pay in that panel.

The default goals use the ranges from Ramit Sethi's Conscious Spending Plan and expect groups named Fixed Costs, Investments, Savings Goals and Guilt-Free Spending. You can set a goal on any group.

## Privacy

The extension only changes how the page looks. It never edits your plan and makes no network requests. Your layout, pay and other figures stay in your browser's extension storage. A layout file you save from the panel includes those figures, so don't share it publicly.

## Limits

- It works only in the browser where it is installed, not in YNAB's mobile apps.
- Turn sub-groups off before dragging categories in YNAB, because the order on screen differs from YNAB's own.
- It reads YNAB's page structure, so a YNAB redesign can break it.

## Test

Needs Node and Playwright with Chromium. The test uses a mock plan page with made-up numbers.

```
npm install playwright && npx playwright install chromium
node test/test.js
```

Not affiliated with or endorsed by YNAB or Ramit Sethi.

## License

[MIT](LICENSE)
