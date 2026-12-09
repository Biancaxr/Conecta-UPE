import AxeBuilder from '@axe-core/playwright';
import {expect,type Page} from '@playwright/test';
export async function expectNoHorizontalOverflow(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(0);}
export async function expectNoSeriousA11yViolations(page:Page,label:string){const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();expect(result.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>v.id+': '+v.help),label).toEqual([]);}
export function collectPageErrors(page:Page){const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));return errors;}
