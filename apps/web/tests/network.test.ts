import { afterEach, expect, it, vi } from "vitest";
import { apiJson } from "../src/lib/api";
afterEach(() => vi.unstubAllGlobals());
it("bloqueia alterações offline sem enfileirar ou confirmar sucesso", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("navigator", { onLine: false });
  await expect(
    apiJson("/v1/campaigns", { method: "POST", body: { title: "Rascunho" } }),
  ).rejects.toThrow("Verifique a conexão");
  expect(fetch).not.toHaveBeenCalled();
});
it("aguarda a confirmação do servidor antes de resolver uma alteração", async () => {
  let resolve!: (response: Response) => void;
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((done) => {
          resolve = done;
        }),
    ),
  );
  let confirmed = false;
  const saved = apiJson("/v1/campaigns", {
    method: "POST",
    body: { title: "Rascunho" },
  }).then(() => {
    confirmed = true;
  });
  await Promise.resolve();
  expect(confirmed).toBe(false);
  resolve(
    new Response(JSON.stringify({ message: "Sem permissão" }), { status: 403 }),
  );
  await expect(saved).rejects.toThrow("Sem permissão");
  expect(confirmed).toBe(false);
});
