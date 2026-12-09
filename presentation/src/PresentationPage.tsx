import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Mail,
  UsersRound,
  MessageCircle,
  Repeat2,
  GraduationCap,
  CalendarDays,
  ClipboardList,
  MessageSquareText,
  Sparkles,
  Megaphone,
  FolderOpen,
  Handshake,
  Lightbulb,
  Check,
  Target,
  Search,
  Inbox,
  Smartphone,
  Compass,
  Wrench,
  Sprout,
  Link2,
  Network,
  type LucideIcon,
} from "lucide-react";
const symbols: Record<string, LucideIcon> = {
  mail: Mail,
  users: UsersRound,
  message: MessageCircle,
  repeat: Repeat2,
  graduation: GraduationCap,
  calendar: CalendarDays,
  clipboard: ClipboardList,
  reply: MessageSquareText,
  sparkles: Sparkles,
  megaphone: Megaphone,
  folder: FolderOpen,
  handshake: Handshake,
  lightbulb: Lightbulb,
  check: Check,
  target: Target,
  search: Search,
  inbox: Inbox,
  phone: Smartphone,
  compass: Compass,
  tools: Wrench,
  sprout: Sprout,
  link: Link2,
  network: Network,
};
function SimpleIcon({ name }: { name: string }) {
  const Icon = symbols[name] || MessageCircle;
  return (
    <Icon className="presentation-icon" strokeWidth={1.5} aria-hidden="true" />
  );
}
import "./presentation.css";
const presentationBase = window.location.pathname.startsWith("/academico/")
  ? "/academico/"
  : import.meta.env.BASE_URL;
const asset = (name: string) => presentationBase + name;
const originUrl = new URL(window.location.origin);
originUrl.port = "4173";
const crmOrigin = (import.meta.env.VITE_CRM_URL || originUrl.origin).replace(
  /\/$/,
  "",
);
const crm = (path: string) => crmOrigin + path;
const home = asset(""),
  painsUrl = asset("dores"),
  demoUrl = crm("/demonstracao");
const pains = [
  {
    icon: "mail",
    title: "Listas manuais e mensagens para o público errado",
    situation: "Quem precisa receber este comunicado?",
    solution: "Avisos direcionados, com conferência antes do envio.",
    body: "A equipe seleciona estudantes ou docentes, unidade, curso e período. Confere os destinatários, as exclusões e o resultado do teste na própria campanha.",
    result:
      "Um comunicado preparado para o público escolhido, com a seleção visível.",
    href: crm("/avisos"),
    action: "Conhecer os avisos",
    access: "Área da equipe · login",
  },
  {
    icon: "users",
    title: "Sobrecarga e dependência de uma única pessoa",
    situation: "Se essa pessoa não estiver, quem continua a demanda?",
    solution: "Responsável, prazo e status no próprio registro.",
    body: "Processos e atendimentos deixam visível quem cuida de cada solicitação. As equipes podem distribuir tarefas e encaminhar o acompanhamento entre unidades.",
    result:
      "Mais clareza para compartilhar o trabalho e acompanhar o que está pendente.",
    href: crm("/processos"),
    action: "Explorar os processos",
    access: "Área da equipe · login",
  },
  {
    icon: "message",
    title: "Dúvidas espalhadas e falta de uma entrada organizada",
    situation: "Onde o estudante pode pedir ajuda?",
    solution: "Central de Dúvidas acessível pelo celular.",
    body: "O QR abre a Central. Uma pergunta enviada pelo formulário chega à fila com protocolo individual. O canal de e-mail abre o aplicativo com o endereço institucional, quando configurado.",
    result: "Um caminho claro do pedido de ajuda à resposta da equipe.",
    href: crm("/central/"),
    action: "Experimentar a Central",
    access: "Acesso público",
  },
  {
    icon: "repeat",
    title: "As mesmas perguntas em matrículas e editais",
    situation: "Estamos respondendo isso de novo?",
    solution: "Termômetro para reconhecer temas. Guia para orientar.",
    body: "A equipe consulta os assuntos mais frequentes por período e unidade, abre a fila filtrada e transforma uma resposta em rascunho de FAQ. A orientação passa por revisão antes de ser publicada.",
    result:
      "Uma dúvida recorrente pode virar uma orientação que outras pessoas encontram.",
    href: crm("/orientacao"),
    action: "Abrir Termômetro e Guia",
    access: "Área da equipe · login",
  },
  {
    icon: "graduation",
    title: "Perda de contato quando o vínculo muda",
    situation: "Como continuar perto de quem passou pela UPE?",
    solution: "Contatos e vínculos ao longo da trajetória acadêmica.",
    body: "A ficha reúne e-mail institucional, contato pessoal e vínculos. A jornada acompanha ingresso, vida acadêmica e egresso, preservando as informações do relacionamento.",
    result: "A relação com a universidade pode continuar depois da graduação.",
    href: crm("/comunidade"),
    action: "Conhecer a Comunidade",
    access: "Área da equipe · login",
  },
  {
    icon: "calendar",
    title: "Tarefas repetitivas e datas que passam despercebidas",
    situation: "Como organizar o que se repete na rotina?",
    solution: "Modelos reutilizáveis e rotinas demonstráveis.",
    body: "O projeto reúne modelos de mensagens, calendário e uma demonstração de recorrências para aniversários e tempo de vínculo. As rotinas do laboratório são simuladas e identificadas.",
    result:
      "Menos preparação repetida e uma visão organizada das próximas ações.",
    href: demoUrl + "?aba=rotinas",
    action: "Ver as rotinas demonstrativas",
    access: "Laboratório simulado · login",
  },
] as const;
const steps = [
  {
    label: "A pergunta no celular",
    icon: "graduation",
    title: "O estudante sabe por onde começar.",
    body: "Ana abre a Central pelo celular e envia sua dúvida. O formulário gera um protocolo e coloca a solicitação na fila.",
    speaker: "Ana, estudante",
    message:
      "Quais documentos preciso apresentar para confirmar minha matrícula?",
    status: "Pergunta recebida pela Central",
    action: "Experimentar a Central",
    href: crm("/central/"),
  },
  {
    label: "A equipe em ação",
    icon: "clipboard",
    title: "A demanda ganha responsável e status.",
    body: "A secretaria confere a pergunta, define quem vai cuidar dela e acompanha o andamento no próprio atendimento.",
    speaker: "Equipe da secretaria",
    message:
      "Vamos conferir a solicitação e preparar a orientação para a estudante.",
    status: "Responsável definido · Em atendimento",
    action: "Abrir a fila da equipe",
    href: crm("/central-equipe"),
  },
  {
    label: "A orientação de volta",
    icon: "reply",
    title: "A resposta fica ao alcance do estudante.",
    body: "Ana consulta a resposta pelo link privado do atendimento. Se o assunto se repetir, a equipe pode preparar uma orientação no Guia.",
    speaker: "Secretaria para Ana",
    message:
      "Consulte o edital de matrícula e confirme com a secretaria os documentos e os canais de envio indicados.",
    status: "Resposta disponível no link privado",
    action: "Conhecer o Guia público",
    href: crm("/central/?aba=guia"),
  },
] as const;
function Credits() {
  return (
    <div className="presentation-credits">
      <p>
        <SimpleIcon name="graduation" /> Universidade de Pernambuco (UPE)
      </p>
      <dl>
        <div>
          <dt>Disciplina</dt>
          <dd>Sistemas de Informação II</dd>
        </div>
        <div>
          <dt>Professor</dt>
          <dd>Tarcisio Lucas</dd>
        </div>
        <div>
          <dt>Alunas</dt>
          <dd>Bruna Mylena, Laura Júlia, Maria Bianca e Maria Leticia</dd>
        </div>
      </dl>
    </div>
  );
}
export default function PresentationPage(_props: { view?: "home" | "pains" }) {
  const [qr, setQr] = useState("");
  const [intro, setIntro] = useState(() => {
    try {
      return (
        _props.view !== "pains" &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches &&
        !sessionStorage.getItem("conecta-opening-v2")
      );
    } catch {
      return false;
    }
  });
  const finishIntro = () => {
    setIntro(false);
    try {
      sessionStorage.setItem("conecta-opening-v2", "1");
    } catch {}
  };
  useEffect(() => {
    if (!intro) return;
    const timer = window.setTimeout(finishIntro, 2100);
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => {
      if (preference.matches) finishIntro();
    };
    preference.addEventListener("change", changed);
    return () => {
      clearTimeout(timer);
      preference.removeEventListener("change", changed);
    };
  }, [intro]);
  useEffect(() => {
    if (_props.view === "pains")
      document.getElementById("dores")?.scrollIntoView();
    if (
      ["localhost", "127.0.0.1", "[::1]"].includes(new URL(crmOrigin).hostname)
    )
      return;
    QRCode.toDataURL(crm("/central/"), { width: 180, margin: 2 })
      .then(setQr)
      .catch(() => {});
  }, []);
  const frame = (
    id: string,
    kicker: string,
    title: string,
    content: React.ReactNode,
  ) => (
    <section className="academic-frame" id={id}>
      <div className="frame-heading">
        <p>{kicker}</p>
        <h2>{title}</h2>
      </div>
      {content}
    </section>
  );
  return (
    <div className="academic-page">
      {intro && (
        <div className="conecta-intro" aria-label="Entrada do Conecta">
          <div className="intro-signal" />
          <div className="intro-brand">
            <span>UNIVERSIDADE DE PERNAMBUCO</span>
            <strong>
              conecta<b>.</b>
            </strong>
            <p>Conexões que acompanham.</p>
          </div>
          <button onClick={finishIntro}>Pular abertura</button>
        </div>
      )}
      <a className="academic-skip" href="#abertura">
        Ir para o conteúdo
      </a>
      <header className="academic-header">
        <a href={home}>
          <img src={asset("upe-colorido.png")} alt="UPE" />{" "}
          <strong>conecta.</strong>
        </a>
        <nav aria-label="Seções da apresentação">
          <a href="#o-projeto">O projeto</a>
          <a href="#dores">Dores e soluções</a>
          <a href="#demonstracao">Na prática</a>
          <a href={crm("/inicio")}>Acessar o CRM</a>
        </nav>
      </header>
      <main>
        <section className="academic-frame academic-opening" id="abertura">
          <div>
            <p className="eyebrow">UPE CONECTA · CRM ACADÊMICO</p>
            <h1>
              Uma universidade
              <br />
              <span>mais próxima.</span>
            </h1>
            <p>
              UPE Conecta reúne atendimento, comunicação e relacionamento ao
              longo da trajetória acadêmica.
            </p>
            <div className="opening-actions">
              <a className="academic-button" href="#o-projeto">
                Conheça o projeto
              </a>
              <button className="replay-opening" onClick={() => setIntro(true)}>
                <Sparkles aria-hidden="true" />
                Rever entrada
              </button>
            </div>
            <Credits />
          </div>
          <div className="connection-art" aria-label="Comunidade conectada">
            <Network />
            <strong>
              conecta<span>.</span>
            </strong>
            <p>Uma comunidade conectada</p>
            <span className="network-node node-students">
              <GraduationCap aria-hidden="true" />
              Estudantes
            </span>
            <span className="network-node node-teachers">
              <UsersRound aria-hidden="true" />
              Docentes
            </span>
            <span className="network-node node-team">
              <ClipboardList aria-hidden="true" />
              Equipe
            </span>
            <span className="network-node node-alumni">
              <Handshake aria-hidden="true" />
              Egressos
            </span>
          </div>
        </section>
        {frame(
          "o-projeto",
          "01 · O QUE É O CONECTA",
          "Um caminho claro entre a comunidade e a UPE.",
          <div className="frame-columns">
            <p className="lead">
              Um CRM acadêmico organiza os vínculos, as demandas e a comunicação
              da universidade em um ambiente compartilhado.
            </p>
            <div className="visible-cards">
              <article>
                <UsersRound />
                <h3>Comunidade</h3>
                <p>
                  Contatos e vínculos para acompanhar a trajetória de cada
                  pessoa.
                </p>
              </article>
              <article>
                <MessageCircle />
                <h3>Atendimento</h3>
                <p>
                  Central pública, protocolo, responsável e resposta pelo link
                  privado.
                </p>
              </article>
              <article>
                <Megaphone />
                <h3>Comunicação</h3>
                <p>
                  Avisos para o público escolhido, com conferência e teste antes
                  do envio.
                </p>
              </article>
            </div>
          </div>,
        )}
        {frame(
          "universidade-publica",
          "02 · APLICAÇÃO EM UMA UNIVERSIDADE PÚBLICA",
          "Muitos vínculos. Uma rotina compartilhada.",
          <div className="visible-cards">
            <article>
              <GraduationCap />
              <h3>Para estudantes e docentes</h3>
              <p>
                Uma entrada pública para dúvidas, orientações e acompanhamento,
                sem exigir conta para pedir ajuda.
              </p>
            </article>
            <article>
              <ClipboardList />
              <h3>Para a equipe</h3>
              <p>
                Demandas com responsável, prazo e status. Acesso aos módulos
                conforme o perfil e a unidade.
              </p>
            </article>
            <article>
              <FolderOpen aria-hidden="true" />
              <h3>Para a instituição</h3>
              <p>
                Comunicação segmentada e continuidade do relacionamento, com
                revisão antes de publicar orientações.
              </p>
            </article>
          </div>,
        )}
        {pains.map((pain, i) =>
          frame(
            i === 0 ? "dores" : `dor-${i + 1}`,
            `03 · DORES E SOLUÇÕES · ${i + 1} DE ${pains.length}`,
            pain.title,
            <div className="pain-pair">
              <article>
                <SimpleIcon name={pain.icon} />
                <p className="eyebrow">A DOR</p>
                <h3>{pain.situation}</h3>
              </article>
              <article>
                <p className="eyebrow">A SOLUÇÃO NO CONECTA</p>
                <h3>{pain.solution}</h3>
                <p>{pain.body}</p>
                <p className="result">{pain.result}</p>
                <a href={pain.href}>{pain.action}</a>
                <small>{pain.access}</small>
              </article>
            </div>,
          ),
        )}
        {steps.map((step, i) =>
          frame(
            i === 0 ? "demonstracao" : `demonstracao-${i + 1}`,
            `04 · DEMONSTRAÇÃO PRÁTICA · ${i + 1} DE 3`,
            step.title,
            <div className="frame-columns">
              <div>
                <h3>{step.label}</h3>
                <p>{step.body}</p>
                <a className="academic-button" href={step.href}>
                  {step.action}
                </a>
              </div>
              <article className="example-card">
                <p className="eyebrow">EXEMPLO FICTÍCIO · MATRÍCULA</p>
                <SimpleIcon name={step.icon} />
                <h3>{step.speaker}</h3>
                <p>{step.message}</p>
                <p className="result">{step.status}</p>
              </article>
            </div>,
          ),
        )}
        {frame(
          "demonstracao-avisos",
          "04 · DEMONSTRAÇÃO PRÁTICA · AVISO",
          "Do público escolhido ao resultado do teste.",
          <>
            <div className="visible-cards">
              <article>
                <h3>1. Selecionar</h3>
                <p>
                  Escolha estudantes ou professores dos cursos de Sistemas de
                  Informação e Administração.
                </p>
              </article>
              <article>
                <h3>2. Conferir</h3>
                <p>
                  Revise os destinatários, as exclusões, o assunto e a mensagem.
                  Salve o rascunho.
                </p>
              </article>
              <article>
                <h3>3. Testar</h3>
                <p>
                  Confirme o envio de teste e acompanhe o resultado na própria
                  campanha.
                </p>
              </article>
            </div>
            <a className="academic-button" href={crm("/avisos")}>
              Abrir os avisos
            </a>
            <p>
              O laboratório demonstra recorrências simuladas. Envios externos
              dependem da configuração do ambiente.
            </p>
          </>,
        )}
        {frame(
          "beneficios",
          "05 · BENEFÍCIOS",
          "Mais clareza para quem pergunta e para quem atende.",
          <div className="visible-cards">
            <article>
              <Compass />
              <h3>Orientação acessível</h3>
              <p>
                Central pelo celular, Guia público e link privado para consultar
                a resposta.
              </p>
            </article>
            <article>
              <UsersRound />
              <h3>Continuidade da equipe</h3>
              <p>
                Responsável e status visíveis no registro, com distribuição do
                trabalho.
              </p>
            </article>
            <article>
              <Target />
              <h3>Comunicação direcionada</h3>
              <p>
                Segmentação e conferência para preparar mensagens ao público
                adequado.
              </p>
            </article>
          </div>,
        )}
        {frame(
          "encerramento",
          "06 · EXPERIMENTE O CONECTA",
          "Uma comunidade mais próxima começa pelo acesso.",
          <div className="frame-columns">
            <div>
              <p className="lead">
                Explore a Central pública ou entre no CRM para conhecer o
                trabalho da equipe.
              </p>
              <a className="academic-button" href={crm("/inicio")}>
                Entrar no UPE Conecta
              </a>
              <a className="academic-button secondary" href={demoUrl}>
                Abrir demonstração funcional
              </a>
              <p>
                Para abrir pelo celular na rede local, use o endereço de rede do
                computador e mantenha os aparelhos no mesmo Wi-Fi.
              </p>
            </div>
            <div className="qr-card">
              {qr ? (
                <img src={qr} alt="QR Code para a Central de Dúvidas" />
              ) : (
                <p>
                  Abra esta apresentação pelo endereço de rede do computador
                  para gerar um QR acessível pelo celular.
                </p>
              )}
              <a href={crm("/central/")}>Abrir Central de Dúvidas</a>
            </div>
          </div>,
        )}
      </main>
      <footer className="academic-footer">
        UPE Conecta · Universidade de Pernambuco{" "}
        <a href={painsUrl}>Dores e soluções</a>
        <a href="#abertura">Voltar ao início</a>
      </footer>
    </div>
  );
}
