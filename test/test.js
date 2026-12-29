// Loads the extension in Chromium against a mock plan page. All numbers are made up.
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXT = path.join(__dirname, '..', 'extension');
const PLAN = {
  'Fixed Costs': [['Rent', 1500, -1500, 0], ['Internet', 60, -60, 0], ['Electric', 90, -80, 10], ['Groceries', 500, -450, 50], ['Gas', 100, -70, 30]],
  'Guilt-Free Spending': [['House Supplies', 50, -20, 30], ['Dining Out', 200, -150, 50], ['Hobbies', 100, -120, -20]],
  'Savings Goals': [['Emergency Fund', 100, 0, 1000]],
  'Investments': [['Index Fund', 500, -500, 0]],
};
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2 });
const cells = ([name, ...nums]) => `<li class="budget-table-cell-name"><button title="${name}">${name}</button></li>` +
  ['budgeted', 'activity', 'available'].map((c, i) => `<li class="budget-table-cell-${c}"><span class="currency">${money(nums[i])}</span></li>`).join('');
let id = 0;
const rows = Object.entries(PLAN).map(([g, cats]) => {
  const sum = (i) => cats.reduce((a, c) => a + c[i], 0);
  return `<ul class="budget-table-row is-master-category">${cells([g, sum(1), sum(2), sum(3)])}</ul>` +
    cats.map((c) => `<ul class="budget-table-row is-sub-category" data-entity-id="c${id++}">${cells(c)}</ul>`).join('');
}).join('');
const HTML = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px system-ui}ul{list-style:none;margin:0;padding:0 0 0 24px;display:flex;height:34px;align-items:center;border-bottom:1px solid #eee}
.is-master-category{background:#dfe3f3;font-weight:700}li{width:120px;text-align:right;padding-right:12px}.budget-table-cell-name{flex:1;text-align:left}li button{border:0;background:none;font:inherit}.budget-toolbar{padding:10px}</style>
<div class="budget-toolbar"></div><div class="budget-table-container">${rows}</div>`;

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ysg-')), {
    channel: 'chromium', headless: true, viewport: { width: 1000, height: 760 }, deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await ctx.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('https://app.ynab.com/mock/budget');
  await page.waitForSelector('.ysg-header');

  const header = (name) => page.locator(`.ysg-header:has-text("${name}")`).first();
  const row = (name) => page.locator(`.budget-table-row:has(button[title="${name}"])`);
  const nums = (name) => header(name).locator('.ysg-num').allTextContents();
  const y = async (loc) => (await loc.boundingBox()).y;
  const drag = async (name, toY) => {
    const b = await header(name).boundingBox();
    await page.mouse.move(b.x + 250, b.y + 15);
    await page.mouse.down();
    await page.mouse.move(b.x + 260, toY, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(120);
  };

  assert.deepEqual(await nums('Recurring Bills'), ['$150.00', '-$140.00', '$10.00']);
  assert.equal(await page.locator('.ysg-goal').count(), 0, 'no goals until pay is entered');

  // One click toggles, even if YNAB redraws during the click.
  const b = await header('Housing').boundingBox();
  await page.mouse.move(b.x + 250, b.y + 15);
  await page.mouse.down();
  await page.evaluate(() => { document.querySelector('[data-entity-id=c4] .currency').firstChild.data = '$100.00 '; });
  await page.waitForTimeout(200);
  await page.mouse.up();
  assert.equal(await row('Rent').isVisible(), false);
  await header('Housing').click();
  assert.equal(await row('Rent').isVisible(), true);

  // Rename.
  await page.click('[aria-label="Rename Housing"]');
  await page.keyboard.type('Home');
  await page.keyboard.press('Enter');
  assert.equal(await header('Home').count(), 1);
  assert.equal(await page.locator('.ysg-input').count(), 0);

  // Goals.
  await page.click('.ysg-open');
  await page.fill('#ysg-panel [aria-label="Monthly take-home pay"]', '4000');
  await page.keyboard.press('Tab');
  await page.click('#ysg-panel button:text-is("Close")');
  assert.deepEqual(await page.locator('.ysg-goal').allTextContents(),
    ['56% · goal 50–60%', '9% · goal 20–35%', '3% · goal 5–10% · $100 short', '13% · goal 10%+']);
  await page.waitForTimeout(150);
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });

  // Drag to another main group: rows and totals follow, and it survives a reload.
  await drag('Car', await y(row('Guilt-Free Spending')) + 20);
  const total = () => row('Guilt-Free Spending').locator('.budget-table-cell-budgeted .currency').getAttribute('data-ysg-total');
  assert.equal(await total(), '$450.00');
  await page.reload();
  await page.waitForSelector('.ysg-header');
  assert.equal(await total(), '$450.00');
  assert.ok(await y(row('Gas')) > await y(row('Guilt-Free Spending')));

  assert.deepEqual(errors, []);
  await ctx.close();
  console.log('All tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
