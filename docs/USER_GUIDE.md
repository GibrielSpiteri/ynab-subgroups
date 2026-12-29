# User guide

- [Install](#install)
- [Sub-groups](#sub-groups)
- [The Sub-groups panel](#the-sub-groups-panel)
- [Goals](#goals)
- [Back up or move your layout](#back-up-or-move-your-layout)
- [Update or remove](#update-or-remove)
- [Problems and fixes](#problems-and-fixes)
- [Privacy](#privacy)

## Install

You need Brave, Chrome or Edge on a computer. It does not work in YNAB's phone apps.

1. On the GitHub page, click **Code**, then **Download ZIP**.
2. Unzip it somewhere you won't move or delete it. The browser runs the extension from that folder.
3. Open your browser's extensions page: `brave://extensions`, `chrome://extensions` or `edge://extensions`.
4. Turn on **Developer mode**.
5. Click **Load unpacked** and choose the folder named `extension`.
6. Open your plan in YNAB and refresh the page.

You should see a **Sub-groups** button at the top of your plan. If your categories have common names such as Rent or Groceries, some are sorted into sub-groups already.

## Sub-groups

![A plan with sub-groups and goals](preview.png)

A sub-group sits inside one of your YNAB groups and adds up its categories: assigned, activity and available.

| To do this | Do this |
|---|---|
| Open or close a sub-group | Click anywhere on its bar |
| Rename it | Click the pencil, type, press Enter. Esc cancels |
| Change its position | Hold it and drag up or down |
| Show it under another main group | Drag it to that group |
| Cancel a drag | Press Esc before letting go |

![Renaming a sub-group](rename.png)

While you drag, a line shows where the sub-group will land and a label names the main group.

![Dragging a sub-group to another main group](drag.png)

**Dragging to another main group changes only what you see in this browser.** The totals on screen adjust to match. In YNAB itself, and on your phone, the categories stay in their original group. To move them for real, move them in YNAB.

## The Sub-groups panel

Click the **Sub-groups** button on your plan to open it.

![The Sub-groups panel](panel.png)

- **Show sub-groups** turns the extra layer on or off. Your layout is kept.
- **Names and order** lets you rename, reorder and remove sub-groups. The menu beside each name chooses which main group it appears under. **Own group** means wherever its categories are in YNAB.
- **New sub-group name** adds a sub-group. It appears on the plan once it has a category.
- **The category lists**, further down, let you pick a sub-group for each category. **No sub-group** puts it back directly under its main group.

Removing a sub-group never deletes a category.

## Goals

Goals appear as a label on each main group: green when you are on target, orange when you are not, with the gap in dollars.

1. Open the panel and enter your **Monthly take-home pay**. If you are paid weekly, multiply one paycheck by 52 and divide by 12. For every two weeks, multiply by 26 and divide by 12.
2. Check the goal for each main group.

| Goal type | Meaning |
|---|---|
| **Stay under** | Orange when the group goes above the higher number |
| **Reach at least** | Orange when the group is below the lower number |
| **% of wealth yearly** | A share of your **Standing wealth** each year, split into 12 months. Useful for giving |
| **No goal** | No label |

The starting goals are the ranges from Ramit Sethi's Conscious Spending Plan: fixed costs 50–60%, investments 10%, savings goals 5–10% and guilt-free spending 20–35% of take-home pay. They apply to groups with exactly these names: Fixed Costs, Investments, Savings Goals, Guilt-Free Spending. For other groups, pick a goal type in the panel.

Good to know:

- Goals use what you **assigned** this month, not what you spent.
- Early in the month, percentages look low until you have assigned all your pay.
- Point at a label to see the exact amounts. Click it to open the goal settings.
- A group with a "% of wealth yearly" goal can also count toward Guilt-Free Spending. Tick the box under it.

## Back up or move your layout

At the bottom of the panel:

- **Save layout to file** downloads your sub-groups, goals, pay and wealth.
- **Restore from file** loads that file, on this computer or another one.
- **Reset** replaces everything with the starter layout, including your goals, pay and wealth. Save a file first.

The saved file contains your pay and wealth if you entered them, so keep it private.

## Update or remove

**Update:** download the new version, replace the files in the same folder, click reload on the extension in your browser's extensions page, and refresh YNAB. If you load it from a different folder, the browser treats it as a new extension and your layout won't be there. Save your layout to a file first to be safe.

**Remove:** click **Remove** on the extensions page. This deletes your saved layout. Your YNAB plan is not affected.

## Problems and fixes

| Problem | Try this |
|---|---|
| No Sub-groups button | Refresh YNAB and make sure you are on the plan page. Check that the extension is turned on |
| Button is there, but no sub-groups | Tick **Show sub-groups**, expand your YNAB groups, and choose a sub-group for at least one category |
| No goals | Enter your take-home pay, tick **Show goals**, and choose a goal type for the group |
| A sub-group disappeared | If its main group is collapsed in YNAB, expand it. If you moved the sub-group, expand its original group too |
| Dragging categories in YNAB acts oddly | Turn off **Show sub-groups**, drag, then turn it back on. The order on screen differs from YNAB's own |
| It broke after YNAB changed its page | Turn the extension off and open an issue on GitHub |

When you open an issue, hide your amounts and category names in any screenshot.

## Privacy

The extension never edits your plan and makes no network requests. Everything you enter stays in this browser.
