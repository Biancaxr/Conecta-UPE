import { randomUUID } from "node:crypto";
import { badRequest } from "../http-error.js";

export function initialScenario(
  people = [],
  tasks = [],
  date = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  }),
) {
  return {
    version: 1,
    date,
    persona: "team",
    studentId: people[0]?.id || "",
    people: people.map((p) => ({
      ...p,
      links: [
        {
          stage: p.journey_stage,
          course: p.course_or_department,
          current: p.journey_stage !== "Egresso",
        },
      ],
      responses: [],
    })),
    tasks: tasks.map((t) => ({
      ...t,
      history: [
        {
          at: new Date().toISOString(),
          actor: "Equipe",
          text: "Processo incluído no cenário inicial.",
        },
      ],
    })),
    template: {
      title: "Uma trajetória que merece ser celebrada",
      body: "Olá, {{primeiro_nome}}! A UPE celebra este momento com você.",
      color: "#143980",
      occasion: "Feliz aniversário!",
      signature: "Equipe UPE Conecta",
    },
    rules: [
      { id: "birthday", name: "Aniversários", enabled: true },
      { id: "anniversary", name: "Tempo de vínculo", enabled: true },
      {
        id: "celebration",
        name: "Valorização da comunidade",
        enabled: true,
        date,
      },
    ],
    campaigns: [],
    messages: [],
    timeline: [],
    tickets: [],
    articles: [
      {
        id: "matricula",
        title: "Como acompanhar minha matrícula?",
        body: "Neste cenário fictício, consulte os documentos na sua ficha e registre uma dúvida para a equipe.",
        published: true,
      },
      {
        id: "contato",
        title: "Como manter meu contato após a graduação?",
        body: "Mantenha seu e-mail pessoal atualizado e responda à pesquisa de acompanhamento de egressos.",
        published: true,
      },
    ],
    notices: [
      {
        id: "welcome",
        title: "Bem-vindos ao semestre",
        body: "Consulte as oportunidades e participe da oficina de extensão.",
        audience: "all",
        published: true,
        tv: true,
        from: date,
        until: shift(date, 30),
      },
    ],
    surveys: [],
    requests: [],
    feedback: [],
  };
}
export function shift(date, n) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const clean = (value, max = 2000) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw badRequest("Preencha os campos e respeite os tamanhos indicados.");
  return value.trim();
};
const find = (list, id) => {
  const row = list.find((r) => r.id === id);
  if (!row) throw badRequest("Registro demonstrativo não encontrado.");
  return row;
};
const validDate = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v + "T12:00:00Z")) &&
  new Date(v + "T12:00:00Z").toISOString().slice(0, 10) === v;
function note(s, user, text) {
  s.timeline.unshift({
    id: randomUUID(),
    at: new Date().toISOString(),
    actor: user.name,
    text,
  });
}
function members(s, c) {
  return c.recipientIds.map((id) => find(s.people, id));
}
function generate(s, key, title, people) {
  if (s.campaigns.some((c) => c.key === key) || !people.length) return;
  s.campaigns.push({
    id: randomUUID(),
    key,
    title,
    status: "draft",
    date: s.date,
    recipientIds: people.map((p) => p.id),
    subject: s.template.occasion,
    body: s.template.body,
    card: { ...s.template },
  });
}
export function act(s, action, b, user) {
  if (action === "persona") {
    if (!["team", "student"].includes(b.persona))
      throw badRequest("Visão inválida.");
    if (b.persona === "student") find(s.people, b.studentId);
    s.persona = b.persona;
    s.studentId = b.studentId || s.studentId;
    return s;
  }
  const studentActions = [
    "ticket.create",
    "survey.respond",
    "request.create",
    "feedback.create",
  ];
  if (s.persona === "student" && !studentActions.includes(action))
    throw badRequest("Volte à visão da equipe para executar esta ação.");
  if (studentActions.includes(action) && s.persona !== "student")
    throw badRequest("Abra a visão demonstrativa do aluno.");
  if (action === "date") {
    if (!validDate(b.date)) throw badRequest("Informe uma data válida.");
    s.date = b.date;
  } else if (action === "template") {
    s.template = {
      title: clean(b.title, 160),
      body: clean(b.body, 2000),
      occasion: clean(b.occasion, 160),
      signature: clean(b.signature, 120),
      color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : "#143980",
    };
  } else if (action === "rule") {
    const rule = find(s.rules, b.id);
    rule.enabled = b.enabled === true;
    if (b.date !== undefined) {
      if (!validDate(b.date)) throw badRequest("Data inválida.");
      rule.date = b.date;
    }
  } else if (action === "generate") {
    for (const rule of s.rules.filter((r) => r.enabled)) {
      if (rule.id === "celebration" && rule.date === s.date)
        generate(
          s,
          `${rule.id}:${s.date}`,
          `${rule.name} · ${s.date}`,
          s.people.filter((p) => p.communication_consent),
        );
      for (const p of s.people) {
        const date =
          rule.id === "birthday"
            ? p.birth_date
            : rule.id === "anniversary"
              ? p.joined_at
              : null;
        if (!date || !p.communication_consent) continue;
        const md = date.slice(5, 10),
          target = s.date.slice(5);
        const leap =
          md === "02-29" &&
          target === "02-28" &&
          !validDate(s.date.slice(0, 4) + "-02-29");
        if (
          (md === target || leap) &&
          (rule.id === "birthday" || +s.date.slice(0, 4) > +date.slice(0, 4))
        )
          generate(
            s,
            `${rule.id}:${p.id}:${s.date}`,
            `${rule.name} · ${p.name}`,
            [p],
          );
      }
    }
  } else if (action === "campaign.create") {
    const selected = Array.isArray(b.recipientIds)
      ? [...new Set(b.recipientIds)]
      : [];
    if (!selected.length || selected.length > 100)
      throw badRequest("Selecione pelo menos uma pessoa.");
    const people = selected
      .map((id) => find(s.people, id))
      .filter((p) => p.communication_consent);
    if (!people.length)
      throw badRequest("O público selecionado não autorizou comunicação.");
    generate(s, randomUUID(), clean(b.title, 160), people);
  } else if (action === "campaign.approve") {
    if (user.role !== "admin")
      throw badRequest("Somente administrador aprova campanhas.");
    const c = find(s.campaigns, b.id);
    if (c.status !== "draft") throw badRequest("Campanha já revisada.");
    c.status = "approved";
    c.approvedBy = user.name;
  } else if (action === "campaign.send") {
    const c = find(s.campaigns, b.id);
    if (!["approved", "simulated"].includes(c.status))
      throw badRequest("Aprove a campanha antes de simular.");
    members(s, c).forEach((p, i) => {
      if (s.messages.some((m) => m.campaignId === c.id && m.personId === p.id))
        return;
      const destination =
        p.journey_stage === "Egresso"
          ? p.personal_email
          : p.institutional_email || p.personal_email;
      s.messages.push({
        id: randomUUID(),
        campaignId: c.id,
        personId: p.id,
        name: p.name,
        destination: destination || "",
        status:
          !p.communication_consent || !destination
            ? "ignored"
            : i === 0
              ? "failed"
              : "delivered",
        attempts: 1,
        reason:
          !p.communication_consent || !destination
            ? "Sem consentimento ou contato"
            : i === 0
              ? "Falha temporária simulada"
              : "Entrega simulada",
        at: new Date().toISOString(),
      });
    });
    c.status = "simulated";
  } else if (action === "message.retry") {
    const m = find(s.messages, b.id);
    if (m.status !== "failed")
      throw badRequest("Somente falhas permitem nova tentativa.");
    const p = find(s.people, m.personId);
    m.attempts++;
    m.status = p.communication_consent ? "delivered" : "ignored";
    m.reason = p.communication_consent
      ? "Entrega simulada após nova tentativa"
      : "Consentimento revogado";
  } else if (action === "task.update") {
    const t = find(s.tasks, b.id);
    if (!["todo", "in_progress", "completed"].includes(b.status))
      throw badRequest("Etapa inválida.");
    const old = t.status;
    t.status = b.status;
    t.owner_label = clean(b.owner, 100);
    t.history.push({
      at: new Date().toISOString(),
      actor: user.name,
      text: `Etapa ${old} → ${t.status}. Responsável: ${t.owner_label}. ${clean(b.reason, 500)}`,
    });
  } else if (action === "article.save") {
    const a = {
      id: b.id || randomUUID(),
      title: clean(b.title, 160),
      body: clean(b.body, 4000),
      published: b.published === true,
    };
    const old = s.articles.findIndex((r) => r.id === a.id);
    if (old < 0) s.articles.push(a);
    else s.articles[old] = a;
  } else if (action === "ticket.create") {
    s.tickets.push({
      id: randomUUID(),
      personId: s.studentId,
      title: clean(b.title, 160),
      body: clean(b.body),
      status: "open",
      answer: "",
      owner: "Equipe de atendimento",
      at: new Date().toISOString(),
    });
  } else if (action === "ticket.reply") {
    const t = find(s.tickets, b.id);
    t.answer = clean(b.answer);
    t.owner = clean(b.owner, 100);
    t.status = "resolved";
  } else if (action === "notice.create") {
    if (user.role !== "admin")
      throw badRequest("Somente administrador publica comunicados.");
    if (
      !["all", "Discente", "Docente", "Servidor"].includes(b.audience) ||
      !validDate(b.until)
    )
      throw badRequest("Público ou validade inválidos.");
    if (b.until < s.date)
      throw badRequest(
        "A validade não pode ser anterior à data demonstrativa.",
      );
    s.notices.push({
      id: randomUUID(),
      title: clean(b.title, 160),
      body: clean(b.body),
      audience: b.audience,
      published: true,
      tv: b.tv === true,
      from: s.date,
      until: b.until,
    });
  } else if (action === "person.stage") {
    const p = find(s.people, b.id);
    if (
      !["Pré-ingresso", "Vínculo ativo", "Egresso", "Pós-graduação"].includes(
        b.stage,
      )
    )
      throw badRequest("Etapa inválida.");
    if (b.stage === "Egresso" && !validDate(b.graduated))
      throw badRequest("Informe a data de conclusão.");
    if (b.graduated && b.graduated > s.date)
      throw badRequest("Conclusão não pode ser futura.");
    if (
      b.period !== undefined &&
      (!/^\d+$/.test(String(b.period)) || +b.period < 1 || +b.period > 20)
    )
      throw badRequest("Período deve estar entre 1 e 20.");
    if (b.keepCurrent !== true) p.links.forEach((l) => (l.current = false));
    p.links.push({
      stage: b.stage,
      course: clean(b.course, 100),
      current: b.stage !== "Egresso",
    });
    p.journey_stage = b.stage;
    p.course_or_department = b.course.trim();
    if (b.period !== undefined) p.academic_period = +b.period;
    if (typeof b.interest === "string") p.interest = b.interest.slice(0, 160);
    if (b.stage === "Egresso") p.graduated = b.graduated;
  } else if (action === "survey.invite") {
    const p = find(s.people, b.id);
    if (
      p.journey_stage !== "Egresso" ||
      !p.communication_consent ||
      !p.personal_email
    )
      throw badRequest(
        "Escolha um egresso com contato pessoal e consentimento.",
      );
    if (!s.surveys.some((r) => r.personId === p.id && r.date === s.date))
      s.surveys.push({
        id: randomUUID(),
        personId: p.id,
        date: s.date,
        status: "invited",
        expires: shift(s.date, 30),
        version: 1,
      });
  } else if (action === "survey.respond") {
    const r = find(s.surveys, b.id);
    if (
      r.personId !== s.studentId ||
      r.status !== "invited" ||
      r.expires < s.date
    )
      throw badRequest("Convite indisponível para esta pessoa.");
    if (
      ![
        "Empregado",
        "Empreendendo",
        "Estudando",
        "Em busca de oportunidade",
      ].includes(b.employment)
    )
      throw badRequest("Escolha uma situação.");
    r.status = "answered";
    r.employment = b.employment;
    r.comment = typeof b.comment === "string" ? b.comment.slice(0, 2000) : "";
    find(s.people, s.studentId).responses.push({
      surveyId: r.id,
      employment: r.employment,
      date: s.date,
    });
  } else if (action === "request.create") {
    s.requests.push({
      id: randomUUID(),
      personId: s.studentId,
      title: clean(b.title, 160),
      body: clean(b.body),
      reason: clean(b.reason, 500),
      status: "pending",
      answer: "",
    });
  } else if (action === "request.review") {
    if (b.status === "approved" && user.role !== "admin")
      throw badRequest("Somente administrador publica a divulgação aprovada.");
    const r = find(s.requests, b.id);
    if (r.status !== "pending") throw badRequest("Solicitação já avaliada.");
    if (!["approved", "rejected"].includes(b.status))
      throw badRequest("Decisão inválida.");
    r.answer = clean(b.answer);
    r.status = b.status;
    if (r.status === "approved")
      s.notices.push({
        id: randomUUID(),
        title: r.title,
        body: r.body,
        audience: "all",
        published: true,
        tv: false,
        from: s.date,
        until: shift(s.date, 7),
        requestId: r.id,
      });
  } else if (action === "feedback.create") {
    // Feedback anônimo não armazena personId; o operador da simulação permanece no acesso técnico ao cenário.
    s.feedback.push({
      id: randomUUID(),
      author:
        b.anonymous === true ? "Anônimo" : find(s.people, s.studentId).name,
      anonymous: b.anonymous === true,
      subject: clean(b.subject, 160),
      body: clean(b.body),
      date: s.date,
    });
  } else throw badRequest("Ação demonstrativa inválida.");
  note(s, user, `Ação demonstrativa: ${action}.`);
  if (JSON.stringify(s).length > 1_000_000)
    throw badRequest(
      "Limite do cenário atingido. Restaure a demonstração para continuar.",
    );
  return s;
}

export function view(s) {
  if (s.persona !== "student") return s;
  const p = find(s.people, s.studentId);
  return {
    ...s,
    people: [p],
    tasks: [],
    timeline: [],
    campaigns: [],
    messages: [],
    rules: [],
    feedback: [],
    articles: s.articles.filter((a) => a.published),
    tickets: s.tickets.filter((t) => t.personId === p.id),
    surveys: s.surveys.filter((r) => r.personId === p.id),
    requests: s.requests.filter((r) => r.personId === p.id),
    notices: s.notices.filter(
      (n) =>
        n.published &&
        (n.audience === "all" || n.audience === p.relationship_type) &&
        n.from <= s.date &&
        n.until >= s.date,
    ),
  };
}
