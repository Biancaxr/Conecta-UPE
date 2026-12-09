/**
 * Carrega o app atual (dist/*.js) num DOM simulado para comparar as regras portadas
 * em src/domain com o comportamento original. Usado só nos testes de equivalência.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Window } from 'happy-dom';
import type { ConectaState } from '@/data/schema';

const DIST = path.resolve(import.meta.dirname, '../../../dist');
const SCRIPTS = ['app.js', 'calendar.js', 'experience.js', 'profiles.js'];

export interface Legacy {
  templates: Record<string, {title:string;subject:string;body:string}>;
  state: ConectaState;
  recipients(campaign: unknown): Array<{ id: string }>;
  overdue(): Array<{ id: string }>;
  communitySignals(): Array<Record<string, unknown>>;
  calendarItems(start: string, end: string): Array<Record<string, unknown>>;
  setCalendarFilters(type: string, completed: boolean): void;
  csv(rows: unknown[][]): string;
  normalize(value: unknown): string;
  /** Conteúdo do .ics que o app atual baixaria para o mês AAAA-MM. */
  exportIcs(month: string): string;
  /** Preenche e envia o formulário de pessoa do app atual; devolve o aviso exibido. */
  submitPerson(id: string | undefined, values: object): string;
  submitTeamUser(id: string | undefined, values: object): string;
  submitMyProfile(values: object): string;
  toggleTeamUser(id: string): string;
  submitTask(id: string | undefined, values: object, personId?: string): string;
  changeTaskStatus(id: string, status: string): string;
  submitTicket(values: object): string;
  submitTicketUpdate(id: string, values: object): string;
  submitNotice(id: string | undefined, values: object): string;
  submitEvent(id: string | undefined, values: object & { date: string }): string;
  deleteEvent(id: string): string;
  close(): Promise<void>;
}

/** Abre o app atual com o estado informado (ou com os dados de exemplo, se omitido). */
export function loadLegacy(initialState?: unknown): Legacy {
  const window = new Window({
    url: 'http://localhost/',
    settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true },
  });
  if (initialState) window.localStorage.setItem('upe-conecta-v1', JSON.stringify(initialState));
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  window.document.write(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, ''));

  // Os scripts compartilham variáveis globais com const/let; precisam rodar como um único script.
  const source = SCRIPTS.map((file) => fs.readFileSync(path.join(DIST, file), 'utf8')).join(';\n');
  const expose = `;globalThis.__legacy={
    get state(){return state},
    recipients,overdue,communitySignals,calendarItems,csv,normalize,templates,
    setCalendarFilters(type,completed){calendarType=type;calendarCompleted=completed;},
    fillAndSubmit(formSelector,values){
      const form=document.querySelector(formSelector);
      if(!form)throw new Error('Formulário não encontrado: '+formSelector);
      for(const [name,value] of Object.entries(values)){
        const el=form.elements[name];
        if(!el)continue;
        if(el.type==='checkbox')el.checked=!!value;else el.value=value;
      }
      document.getElementById('toast').textContent='';
      form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
      return document.getElementById('toast').textContent;
    },
    submitPerson(id,values){personForm(id);return this.fillAndSubmit('#person-form',values);},
    submitTeamUser(id,values){teamForm(id);return this.fillAndSubmit('#team-user-form',values);},
    submitMyProfile(values){main.innerHTML=profilePage();return this.fillAndSubmit('#my-profile-form',values);},
    submitTask(id,values,personId){taskForm(id,personId);return this.fillAndSubmit('#task-form',values);},
    changeTaskStatus(id,status){document.getElementById('toast').textContent='';const sel=document.createElement('select');sel.className='task-status';sel.dataset.id=id;const o=document.createElement('option');o.value=status;sel.append(o);sel.value=status;document.body.append(sel);sel.dispatchEvent(new Event('change',{bubbles:true}));sel.remove();return document.getElementById('toast').textContent;},
    submitTicket(values){ticketForm();return this.fillAndSubmit('#ticket-form',values);},
    submitTicketUpdate(id,values){ticketDetail(id);return this.fillAndSubmit('#ticket-update',values);},
    submitNotice(id,values){noticeForm(id);return this.fillAndSubmit('#notice-form',values);},
    submitEvent(id,values){calendarEventForm(id,values.date);return this.fillAndSubmit('#calendar-event-form',values);},
    deleteEvent(id){document.getElementById('toast').textContent='';const b=document.createElement('button');b.dataset.action='calendar-delete-confirm';b.dataset.id=id;document.body.append(b);b.click();b.remove();return document.getElementById('toast').textContent;},
    toggleTeamUser(id){document.getElementById('toast').textContent='';teamToggleStatus(id);return document.getElementById('toast').textContent;},
    exportIcs(month){
      let captured='';
      const OriginalBlob=Blob;
      globalThis.Blob=class{constructor(parts){captured=parts.join('');}};
      const create=URL.createObjectURL;URL.createObjectURL=()=>'blob:x';
      const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=()=>{};
      try{calendarMonth=month;calendarICS();}finally{globalThis.Blob=OriginalBlob;URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}
      return captured;
    }
  };`;
  (window as unknown as { eval(code: string): unknown }).eval(source + expose);
  const api = (window as unknown as { __legacy: Omit<Legacy, 'close'> }).__legacy;
  return Object.assign(Object.create(api), { close: () => window.happyDOM.close() }) as Legacy;
}
