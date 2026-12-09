import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const baseUrl=process.env.BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:1440,height:1050},locale:'pt-BR'});
page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(baseUrl);await page.evaluate(()=>localStorage.clear());await page.reload();await page.locator('.integrated-calendar').waitFor();assert.equal(await page.locator('.orbit-map').count(),0);
 await page.locator('nav a[href="#calendar"]').click();await page.getByRole('heading',{name:'Calendário integrado',exact:true}).waitFor();
 await page.getByRole('button',{name:'Novo evento',exact:true}).click();await page.locator('[name="title"]').fill('Reunião de planejamento');await page.locator('[name="time"]').fill('09:00');await page.locator('[name="endTime"]').fill('08:00');await page.getByRole('button',{name:'Salvar evento',exact:true}).click();assert.ok(await page.locator('dialog').isVisible());
 await page.locator('[name="endTime"]').fill('10:30');await page.locator('[name="location"]').fill('Sala de reuniões');await page.locator('textarea[name="description"]').fill('Revisão de campanhas; tarefas e comunicação.');await page.getByRole('button',{name:'Salvar evento',exact:true}).click();
 let event=await page.evaluate(()=>state.calendarEvents[0]);assert.ok(event.id);await page.locator('.cal-day-list [data-action="calendar-detail"]').click();await page.getByRole('button',{name:'Editar evento',exact:true}).click();await page.locator('[name="time"]').fill('10:00');await page.locator('[name="endTime"]').fill('11:00');await page.getByRole('button',{name:'Salvar evento',exact:true}).click();await page.reload();await page.locator('.cal-shell').waitFor();assert.equal(await page.evaluate(()=>state.calendarEvents[0].time),'10:00');
 console.log('PASS: Cadastro, validação de horário, edição e persistência de eventos.');
 const task=await page.evaluate(()=>state.tasks.find(t=>t.status!=='Concluído'));
 await page.evaluate(id=>taskForm(id),task.id);const newDate=await page.evaluate(()=>dayOffset(7));await page.locator('[name="due"]').fill(newDate);await page.getByRole('button',{name:'Salvar processo',exact:true}).click();
 assert.ok(await page.evaluate(({id,date})=>calendarItems(date,date).some(e=>e.id===id&&e.category==='Processos'),{id:task.id,date:newDate}));assert.ok(!await page.evaluate(({id,date})=>calendarItems(date,date).some(e=>e.id===id),{id:task.id,date:task.due}));
 await page.locator('#calendar-type').selectOption('Campanhas');const campaigns=await page.evaluate(()=>{const b=calendarBounds();return calendarItems(b.start,b.end);});assert.ok(campaigns.length>0);assert.ok(campaigns.every(e=>e.category==='Campanhas'));
 console.log('PASS: Integração de prazos e campanhas, com filtros por categoria.');
 await page.locator('#calendar-type').selectOption('Eventos');const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar mês (.ics)',exact:true}).click();const download=await downloadPromise;const buffer=await fs.readFile(await download.path());assert.notEqual(buffer[0],0xef);const ics=buffer.toString('utf8');assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));assert.ok(ics.includes('T100000'));assert.ok(ics.includes('T110000'));assert.ok(ics.includes('SUMMARY:Reunião de planejamento'));assert.ok(ics.split('\r\n').every(l=>Buffer.byteLength(l)<=75));assert.ok(ics.includes('\\;'));
 console.log('PASS: Exportação ICS em UTF-8, horários e campos escapados.');
 await page.locator('.cal-day-list [data-action="calendar-detail"]').click();await page.getByRole('button',{name:'Excluir evento',exact:true}).click();await page.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(await page.evaluate(()=>state.calendarEvents.length),1);await page.getByRole('button',{name:'Excluir evento',exact:true}).click();await page.getByRole('button',{name:'Confirmar exclusão',exact:true}).click();assert.equal(await page.evaluate(()=>state.calendarEvents.length),0);
 console.log('PASS: Exclusão com confirmação e preservação ao cancelar.');
 await page.locator('#calendar-type').selectOption('Todos');await page.locator('#calendar-month').fill('2026-12');await page.locator('#calendar-month').dispatchEvent('change');await page.getByRole('button',{name:'Próximo mês',exact:true}).click();assert.equal(await page.locator('#calendar-month').inputValue(),'2027-01');await page.getByRole('button',{name:'Mês anterior',exact:true}).click();assert.equal(await page.locator('#calendar-month').inputValue(),'2026-12');
 const leap=await page.evaluate(()=>{const p=state.people[0],old=p.birthday;p.birthday='2000-02-29';const yes=calendarItems('2024-02-01','2024-02-29').some(e=>e.id===p.id&&e.category==='Aniversários'),no=calendarItems('2025-02-01','2025-02-28').some(e=>e.id===p.id&&e.category==='Aniversários');p.birthday=old;return {yes,no};});assert.deepEqual(leap,{yes:true,no:false});
 await page.getByRole('button',{name:'Hoje',exact:true}).click();await page.getByRole('button',{name:'Agenda',exact:true}).click();await page.locator('.cal-month-agenda').waitFor();await page.getByRole('button',{name:'Mês',exact:true}).click();await page.locator('.cal-month-grid').waitFor();
 console.log('PASS: Navegação entre anos, datas recorrentes e alternância mês/agenda.');
 await page.screenshot({path:'test-results/calendar-desktop.png',fullPage:true});
 for(const width of [390,768,1280]){await page.setViewportSize({width,height:900});for(const route of ['dashboard','calendar']){await page.goto(baseUrl+'/#'+route);await page.locator('.cal-shell').waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow: '+width+' '+route);}}
 await page.setViewportSize({width:390,height:844});await page.goto(baseUrl+'/#calendar');await page.locator('#sidebar').waitFor({state:'hidden'});await page.screenshot({path:'test-results/calendar-mobile.png',fullPage:true});assert.deepEqual(errors,[]);
 console.log('PASS: Rotas diretas, três larguras de tela e nenhuma exceção no navegador.');
}finally{await browser.close();}
