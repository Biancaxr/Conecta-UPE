import {test,expect} from '@playwright/test';
for(const [oldPath,target] of [['/novo/apresentacao','/'],['/novo/apresentacao/dores','/dores']])test(`link antigo ${oldPath} sai do CRM`,async({page})=>{
 await page.route('http://127.0.0.1:4180/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><h1>Apresentação independente</h1>'}));
 await page.goto(oldPath!);await expect(page).toHaveURL('http://127.0.0.1:4180'+target);await expect(page.getByRole('heading',{name:'Apresentação independente'})).toBeVisible();
});
