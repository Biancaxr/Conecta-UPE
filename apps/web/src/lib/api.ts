/**
 * Chamadas à API do piloto. O nginx (e o Vite com API_TARGET) encaminham /api para o serviço.
 * O caminho é absoluto: o app novo fica em /novo/, mas a API continua em /api.
 */
export const API_BASE = '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message = `A API respondeu com o status ${status}.`,
  ) {
    super(message);
  }
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (typeof navigator !== 'undefined' && !navigator.onLine && !['GET','HEAD'].includes((init.method ?? 'GET').toUpperCase())) throw new ApiError(0, 'Sem conexão. Esta ação precisa de internet; tente novamente quando a conexão voltar.');
  return fetch(API_BASE + path, {
    credentials: 'same-origin',
    ...init,
    headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  });
}

/** Chama a API com JSON e lança `ApiError` com a mensagem da API (em português) quando falha. */
export async function apiJson<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Não foi possível acessar a API. Verifique a conexão e tente novamente.');
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const fallback =
      response.status === 401
        ? 'Sua sessão terminou. Entre novamente.'
        : response.status === 403
          ? 'Seu perfil não tem permissão para esta ação.'
          : 'Não foi possível concluir a operação.';
    throw new ApiError(response.status, (data as { message?: string }).message ?? fallback);
  }
  return data as T;
}
