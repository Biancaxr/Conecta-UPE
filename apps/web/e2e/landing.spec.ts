import {test,expect} from '@playwright/test';
import {expectNoHorizontalOverflow,expectNoSeriousA11yViolations} from './helpers';

for(const width of [375,800,1440]){
 test(`entrada pública antes do login em ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.route('**/api/v1/auth/me',route=>route.fulfill({status:401,json:{error:'unauthorized'}}));
  await page.goto('/novo/');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Gente conectada.Universidade presente.');
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousA11yViolations(page,'landing');
  await expect(page.getByRole('link',{name:'Tirar uma dúvida'})).toHaveAttribute('href','/central/');
  await page.screenshot({path:`../../test-results/landing-${width}.png`,fullPage:true});
  await page.getByRole('link',{name:'Entrar no CRM'}).click();
  await expect(page.getByRole('heading',{name:'Acesse o Conecta'})).toBeVisible();
 });
}
