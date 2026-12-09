import { expect, it } from "vitest";
import { campaignTemplates } from "@/domain/campaigns";
import { calendarItems } from "@/domain/calendar";
import { loadLegacy } from "./legacy";

it("preserva os quatro modelos de mensagem do app original", async () => {
  const legacy = loadLegacy();
  try {
    expect(JSON.parse(JSON.stringify(campaignTemplates))).toEqual(
      JSON.parse(JSON.stringify(legacy.templates)),
    );
  } finally {
    await legacy.close();
  }
});

it("calendário usa o público registrado na aprovação, mesmo se o cadastro mudar", async () => {
  const legacy = loadLegacy();
  try {
    const state = legacy.state;
    state.people = [];
    state.campaigns = [
      {
        id: "snapshot",
        title: "Campanha aprovada",
        scope: "Todos",
        stage: "Todas",
        course: "Todos",
        channel: "E-mail",
        status: "Programada",
        date: "2026-12-01",
        scheduledAt: "2026-12-01T15:00:00Z",
        recipientCount: 7,
      },
    ];
    const items = calendarItems(state, "2026-12-01", "2026-12-01", {
      type: "Campanhas",
    });
    expect(items[0]?.detail).toContain("7 destinatário(s)");
    expect(items[0]?.time).toBe("12:00");
  } finally {
    await legacy.close();
  }
});
