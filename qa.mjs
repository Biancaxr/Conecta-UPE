import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const baseUrl=process.env.BASE_URL||'http://127.0.0.1:4173';
import fs from 'node:fs';
fs.mkdirSync('test-results',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1100},locale:'pt-BR'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const check=async(name,fn)=>{await fn();console.log('PASS:',name);};
await page.goto(baseUrl);
await page.evaluate(()=>localStorage.clear());await page.reload();
await page.locator('.future-hero').waitFor();
await page.screenshot({path:'test-results/dashboard-desktop.png',fullPage:true});
await check('Todos os módulos carregam sem erro',async()=>{for(const id of ['people','journey','campaigns','automation','tasks','knowledge','notices','reports','audit','settings']){await page.locator(`nav a[href="#${id}"]`).click();await page.waitForFunction(id=>location.hash==='#'+id,id);assert.ok((await page.locator('main h1').textContent()).length);}});
await check('Cadastro, persistência e histórico da jornada',async()=>{
 await page.locator('nav a[href="#people"]').click();await page.getByRole('button',{name:'Cadastrar pessoa',exact:true}).click();
 await page.locator('input[name="name"]').fill('Pessoa de Teste');await page.locator('input[name="email"]').fill('teste@exemplo.com');await page.locator('input[name="personal"]').fill('teste.pessoal@example.com');await page.locator('[name="birthday"]').fill('1999-03-14');await page.getByRole('button',{name:'Salvar cadastro',exact:true}).click();
 await page.locator('#people-query').fill('Pessoa de Teste');assert.equal(await page.locator('tbody tr').count(),1);
 await page.getByRole('button',{name:/PT Pessoa de Teste/}).click();await page.getByRole('button',{name:'Editar cadastro',exact:true}).click();await page.locator('select[name="stage"]').selectOption('Egresso');await page.getByRole('button',{name:'Salvar cadastro',exact:true}).click();
 await page.reload();await page.locator('#people-query').fill('Pessoa de Teste');await page.getByRole('button',{name:/PT Pessoa de Teste/}).click();await page.getByText('Jornada atualizada: Pré-ingresso → Egresso',{exact:true}).waitFor();await page.getByRole('button',{name:'Fechar janela',exact:true}).click();
});
await check('Campanha segmentada respeita filtros e preferências',async()=>{
 await page.locator('nav a[href="#campaigns"]').click();await page.getByRole('button',{name:'Criar campanha',exact:true}).click();await page.locator('[name="title"]').fill('Campanha QA egressos');await page.locator('[name="scope"]').selectOption('Discente');await page.locator('[name="stage"]').selectOption('Egresso');await page.locator('[name="status"]').selectOption('Programada');await page.getByRole('button',{name:'Salvar campanha',exact:true}).click();
 const card=page.locator('.campaign-card').filter({hasText:'Campanha QA egressos'});await card.getByRole('button',{name:'Prévia',exact:true}).click();assert.equal(await page.locator('.person-history').count(),4);assert.ok((await page.locator('.campaign-preview').textContent()).includes('Juliana'));const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar destinatários'}).click();assert.equal((await dl).suggestedFilename(),'destinatarios-campanha.csv');await page.getByRole('button',{name:'Fechar janela',exact:true}).click();
});
await check('Mudança de etapa gera histórico de processo',async()=>{
 await page.locator('nav a[href="#tasks"]').click();const card=page.locator('.task-card').filter({hasText:'Validar contatos da comunidade'});await card.locator('select').selectOption('Concluído');await page.locator('.journey-column').filter({has:page.locator('.column-title').filter({hasText:'Concluído'})}).getByRole('heading',{name:'Validar contatos da comunidade'}).waitFor();await page.locator('nav a[href="#audit"]').click();await page.getByText('A fazer → Concluído',{exact:false}).waitFor();
});
await check('Simulação não duplica campanhas no mesmo dia',async()=>{
 await page.locator('nav a[href="#automation"]').click();await page.getByRole('button',{name:'Simular rotinas',exact:true}).click();const n=await page.evaluate(()=>JSON.parse(localStorage.getItem('upe-conecta-v1')).campaigns.length);await page.getByRole('button',{name:'Simular rotinas',exact:true}).click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('upe-conecta-v1')).campaigns.length),n);
});
await check('Dúvida só é resolvida com resposta registrada',async()=>{
 await page.locator('nav a[href="#knowledge"]').click();await page.getByRole('button',{name:'Registrar dúvida',exact:true}).click();await page.locator('[name="title"]').fill('Dúvida QA');await page.locator('[name="requester"]').fill('Pessoa QA');await page.getByRole('button',{name:'Registrar dúvida',exact:true}).last().click();await page.locator('.ticket').filter({hasText:'Dúvida QA'}).getByRole('button',{name:'Acompanhar',exact:true}).click();await page.locator('[name="status"]').selectOption('Resolvido');await page.getByRole('button',{name:'Atualizar atendimento',exact:true}).click();assert.ok(await page.locator('dialog').isVisible());await page.locator('[name="answer"]').fill('Orientação de teste registrada.');await page.getByRole('button',{name:'Atualizar atendimento',exact:true}).click();await page.locator('.ticket').filter({hasText:'Dúvida QA'}).getByText('Resolvido',{exact:true}).waitFor();
});
await check('Comunicação salva e busca global funciona',async()=>{
 await page.locator('nav a[href="#notices"]').click();await page.getByRole('button',{name:'Novo comunicado',exact:true}).click();await page.locator('[name="title"]').fill('Comunicado QA');await page.locator('[name="body"]').fill('Conteúdo da comunicação de teste.');await page.getByRole('button',{name:'Salvar no mural',exact:true}).click();await page.getByRole('heading',{name:'Comunicado QA',exact:true}).waitFor();await page.keyboard.press('Control+k');await page.locator('#command-input').fill('Pessoa de Teste');await page.locator('#command-input').press('Enter');await page.getByRole('heading',{name:'Pessoa de Teste',exact:true}).waitFor();await page.getByRole('button',{name:'Fechar janela',exact:true}).click();
});
await check('Conteúdo de usuário é renderizado como texto',async()=>{await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('upe-conecta-v1'));s.people[0].name='<img src=x onerror="window.injected=true">';localStorage.setItem('upe-conecta-v1',JSON.stringify(s));});await page.reload();await page.locator('nav a[href="#people"]').click();assert.equal(await page.evaluate(()=>window.injected),undefined);assert.equal(await page.locator('main img[src="x"]').count(),0);});
await check('Layout móvel sem transbordamento e menu operável',async()=>{await page.evaluate(()=>localStorage.clear());await page.reload();await page.setViewportSize({width:390,height:844});await page.goto(baseUrl+'/#dashboard');await page.locator('#sidebar').waitFor({state:'hidden'});await page.screenshot({path:'test-results/dashboard-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.getByRole('button',{name:'Abrir menu'}).click();await page.locator('nav a[href="#people"]').click();assert.ok(await page.locator('main h1').isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));});
assert.deepEqual(errors,[]);console.log('PASS: Nenhuma exceção no navegador');await browser.close();
