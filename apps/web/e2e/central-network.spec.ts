import {test,expect} from '@playwright/test';
test('Central e serviços funcionam na rede sem crypto.randomUUID',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true}));
 await page.route('**/api/public/central',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{email:'central@example.test',baseUrl:'',testMode:true,units:[{id:'00000000-0000-0000-0000-000000000001',name:'Campus [TESTE]'}],categories:[{id:'matricula',name:'Matrícula'}],courses:[]}});
  expect(route.request().postDataJSON().requestId).toMatch(/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/);
  return route.fulfill({status:201,json:{protocol:'UPE-TESTE-REDE',testMode:true}});
 });
 await page.goto('/novo/central/');await expect(page.getByRole('heading',{name:'Central de Dúvidas',level:1,exact:true})).toBeVisible();
 await page.getByLabel('Nome',{exact:true}).fill('Aluno [TESTE]');await page.getByLabel('E-mail para resposta').fill('aluno@example.test');await page.getByRole('textbox',{name:'Mensagem',exact:true}).fill('[TESTE] Preciso de orientação para matrícula.');await page.getByRole('button',{name:'Enviar dúvida e gerar protocolo'}).click();await expect(page.getByText('Protocolo UPE-TESTE-REDE',{exact:true})).toBeVisible();
});
