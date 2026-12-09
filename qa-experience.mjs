import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const baseUrl=process.env.BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:1440,height:1000},locale:'pt-BR'});
page.setDefaultTimeout(10000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(baseUrl);await page.evaluate(()=>localStorage.clear());await page.reload();await page.locator('.future-hero').waitFor();
 await page.locator('.integrated-calendar').waitFor();assert.equal(await page.locator('.orbit-map').count(),0);console.log('PASS: Integrated calendar replaces the relationship map.');
 await page.getByRole('button',{name:'Gerenciar prioridades',exact:true}).click();await page.locator('dialog .signal-card').first().getByRole('button',{name:'Atualizar processo',exact:true}).click();await page.locator('select[name="status"]').selectOption('Concluído');await page.getByRole('button',{name:'Salvar processo',exact:true}).click();assert.equal(await page.locator('.signal-card.red').count(),0);
 console.log('PASS: Resolver um processo remove o sinal de prazo vencido.');
 await page.keyboard.press('Control+k');await page.locator('#command-input').fill('campanha egressos');await page.locator('#command-input').press('Enter');assert.equal(await page.locator('[name="stage"]').inputValue(),'Egresso');await page.getByRole('button',{name:'Fechar janela'}).click();
 await page.keyboard.press('/');await page.locator('#command-input').fill('Mariana');await page.locator('#command-input').press('Enter');await page.getByRole('heading',{name:'Mariana Costa',exact:true}).waitFor();await page.getByRole('button',{name:'Fechar janela'}).click();
 console.log('PASS: Comandos abrem campanhas segmentadas e perfis por nome.');
 await page.locator('[data-action="moment-campaign"]').first().click();const expected=await page.evaluate(()=>JSON.parse(localStorage.getItem('upe-conecta-v1')).people.filter(p=>p.birthday.slice(5)===new Date().toLocaleDateString('en-CA').slice(5)).length);assert.ok((await page.locator('#recipient-count').textContent()).includes('1 destinat'));await page.getByRole('button',{name:'Salvar campanha',exact:true}).click();const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('upe-conecta-v1')).campaigns[0]);assert.equal(saved.recipientIds.length,1);
 console.log('PASS: Mensagem de aniversário conserva os destinatários do momento.');
 await page.locator('nav a[href="#automation"]').click();await page.locator('.lab-rule-tabs [data-id="anniversary"]').click();await page.getByRole('heading',{name:'Aniversário de ingresso',exact:true}).waitFor();await page.locator('.flow-step button[data-action="template"]').click();await page.locator('[name="subject"]').fill('Nova mensagem de reconhecimento');await page.getByRole('button',{name:'Salvar modelo',exact:true}).click();await page.getByText('Nova mensagem de reconhecimento',{exact:true}).waitFor();
 console.log('PASS: Laboratório troca eventos e persiste modelos personalizados.');
 await page.screenshot({path:'test-results/laboratorio-desktop.png',fullPage:true});
 await page.goto(baseUrl+'/#dashboard');await page.evaluate(()=>localStorage.clear());await page.reload();await page.locator('.future-hero').waitFor();await page.screenshot({path:'test-results/command-center-desktop.png',fullPage:true});
 for(const width of [390,768,1280]){
  await page.setViewportSize({width,height:900});
  for(const id of ['dashboard','calendar','people','journey','campaigns','automation','tasks','knowledge','notices','reports','audit','settings']){
   await page.goto(baseUrl+'/#'+id);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow: '+id+' @ '+width);
  }
 }
 await page.setViewportSize({width:390,height:844});await page.goto(baseUrl+'/#dashboard');await page.locator('#sidebar').waitFor({state:'hidden'});await page.screenshot({path:'test-results/command-center-mobile.png',fullPage:true});await page.getByRole('button',{name:'Abrir central de comandos'}).click();await page.locator('#command-input').waitFor();
 console.log('PASS: 11 módulos em três larguras e comandos acessíveis no celular.');assert.deepEqual(errors,[]);console.log('PASS: Nenhuma exceção no navegador.');
}finally{await browser.close();}
