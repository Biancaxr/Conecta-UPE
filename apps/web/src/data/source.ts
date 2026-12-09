import { useSession } from '@/features/auth/session';

/**
 * De onde vêm os dados: da API quando há sessão, ou do navegador (compartilhado com o app
 * atual) no modo demonstração.
 */
export function useDataSource(): 'api' | 'local' {
  const session = useSession();
  return session.data?.mode === 'authenticated' ? 'api' : 'local';
}
