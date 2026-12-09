import { chromium } from 'playwright-core';
const out = '/tmp/shots/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const url = 'http://localhost:4173/';
await page.goto(url); await page.waitForSelector('.hero');
await page.screenshot({ path: out + '1-week.png' });

// Start Full Body 1, type the first set, log it
await page.click('.hero'); await page.waitForSelector('.ex-name');
const inputs = page.locator('.step-input');
await inputs.nth(0).fill('30'); await inputs.nth(1).fill('10');
await page.click('.btn-log');
await page.waitForSelector('.toast');
await page.screenshot({ path: out + '2-logged.png' });

// Kill / reload mid-workout: set must still be there
await page.reload(); await page.waitForSelector('.set-done');
console.log('after reload, done sets:', await page.locator('.set-done').count());
// Set 2: placeholder should be previous set; log with one tap
console.log('set2 placeholder:', await inputs.nth(0).getAttribute('placeholder'), await inputs.nth(1).getAttribute('placeholder'));
await page.click('.btn-log'); await page.click('.btn-log');
await page.waitForTimeout(300); console.log('done sets now:', await page.locator('.set-done').count());
await page.screenshot({ path: out + '3-three-sets.png' });

// Swap sheet on next exercise
await page.click('.ex-nav .btn:last-child'); await page.waitForTimeout(200);
await page.click('text=⇄ Swap'); await page.waitForSelector('.sheet');
await page.screenshot({ path: out + '4-swap.png' });
await page.click('.sheet .icon-btn');

// Finish
await page.click('text=Finish'); await page.click('.sheet .btn-primary');
await page.waitForSelector('.days');

// Next week: FB1 again via day sheet (simulate) -> check greyed prefill
await page.click('[aria-label="Next week"]');
await page.locator('.day').nth(0).click();
await page.click('text=Log activity'); await page.click('text=Running'); await page.click('text=45 min');
await page.screenshot({ path: out + '5-activity.png' });
await page.click('.sheet .btn-primary.btn-block');
await page.locator('.day').nth(1).click();
await page.click('.sheet >> text=FB 1');
await page.waitForSelector('.ex-name');
console.log('next-week placeholders:', await inputs.nth(0).getAttribute('placeholder'), await inputs.nth(1).getAttribute('placeholder'));
await page.screenshot({ path: out + '6-prefill.png' });
await page.click('[aria-label="Back to week"]'); await page.waitForSelector('.days');
await page.screenshot({ path: out + '7-week-next.png' });
console.log('errors:', errors);
await browser.close();
