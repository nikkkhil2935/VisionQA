import { chromium } from '@playwright/test';
import { expect, it } from 'vitest';
import { scenarios, render, defects } from '../fixtures/index.js';
it('renders clean and all seven mutations reproducibly', async () => {
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
  const rows=scenarios();
  for(const bug of ['clean',...defects]){
   const row=rows.find(r=>r.bug===bug&&r.viewport==='mobile')!;
   const capture=async()=>{await page.setContent(render(row));await page.evaluate(()=>document.fonts.ready);return page.screenshot({animations:'disabled',fullPage:true});};
   const first=await capture();
   expect(await capture()).toEqual(first);
   expect(await page.locator('body').getAttribute('data-bug')).toBe(bug);
   if(bug==='mobile_overflow')expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeGreaterThan(390);
   if(bug==='blocking_popup')expect(await page.locator('[role=dialog]').isVisible()).toBe(true);
   if(bug==='broken_layout')expect(await page.locator('style').count()).toBe(0);
   if(bug==='placeholder')expect(await page.getByText('Lorem ipsum placeholder').isVisible()).toBe(true);
  }
 } finally {await browser.close();}
},60000);
