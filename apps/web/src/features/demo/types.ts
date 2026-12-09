export interface Person {
  id: string;
  name: string;
  relationship_type: string;
  journey_stage: string;
  course_or_department: string;
  academic_period: number | null;
  birth_date: string | null;
  joined_at: string | null;
  personal_email: string | null;
  institutional_email: string | null;
  communication_consent: boolean;
  graduated?: string;
  links: { stage: string; course: string; current: boolean }[];
  responses: { employment: string; date: string }[];
}
export interface Campaign {
  id: string;
  title: string;
  status: string;
  date: string;
  recipientIds: string[];
  subject: string;
  body: string;
  approvedBy?: string;
  card: Template;
}
export interface Template {
  title: string;
  body: string;
  color: string;
  occasion: string;
  signature: string;
}
export interface Timeline {
  at: string;
  actor: string;
  text: string;
  id?: string;
}
export interface Scenario {
  date: string;
  persona: "team" | "student";
  studentId: string;
  people: Person[];
  template: Template;
  tasks: {
    id: string;
    title: string;
    status: string;
    owner_label: string;
    due_date: string;
    history: Timeline[];
  }[];
  rules: { id: string; name: string; enabled: boolean; date?: string }[];
  campaigns: Campaign[];
  messages: {
    id: string;
    campaignId: string;
    personId: string;
    name: string;
    destination: string;
    status: string;
    reason: string;
    attempts: number;
  }[];
  timeline: Timeline[];
  articles: { id: string; title: string; body: string; published: boolean }[];
  tickets: {
    id: string;
    personId: string;
    title: string;
    body: string;
    status: string;
    answer: string;
    owner: string;
  }[];
  notices: {
    id: string;
    title: string;
    body: string;
    audience: string;
    published: boolean;
    tv: boolean;
    from: string;
    until: string;
  }[];
  surveys: {
    id: string;
    personId: string;
    date: string;
    status: string;
    expires: string;
    employment?: string;
    comment?: string;
  }[];
  requests: {
    id: string;
    personId: string;
    title: string;
    body: string;
    reason: string;
    status: string;
    answer: string;
  }[];
  feedback: {
    id: string;
    author: string;
    anonymous: boolean;
    subject: string;
    body: string;
    date: string;
  }[];
}
