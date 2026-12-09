import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const baseUrl=process.env.BASE_URL||'http://127.0.0.1:4173';
const email=process.env.QA_AUTH_EMAIL;
const password=process.env.QA_AUTH_PASSWORD;
if(!email||!password)throw new Error('QA_AUTH_EMAIL and QA_AUTH_PASSWORD are required');

const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:1280,height:900},locale:'pt-BR'});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));

try{
  await page.goto(baseUrl);
  await page.locator('#auth-form').waitFor();
  assert.ok(await page.locator('body').evaluate(node=>node.classList.contains('auth-locked')));
  await page.locator('[name="email"]').fill(email);
  await page.locator('[name="password"]').fill(password);
  await page.getByRole('button',{name:'Entrar no ambiente'}).click();
  await page.locator('body.auth-ready').waitFor();
  await page.locator('main h1').waitFor();
  assert.ok(await page.getByRole('button',{name:'Sair'}).isVisible());
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('button',{name:'Sair'}).click();
  await page.locator('#auth-form').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS: Login, sessão, layout móvel e logout do piloto institucional.');
}finally{
  await browser.close();
}
