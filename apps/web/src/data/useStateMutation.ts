import { useMutation } from '@tanstack/react-query';
import { RuleError } from '@/domain/audit';
import type { ConectaState } from './schema';
import { updateState } from './storage';

/**
 * Executa uma regra do domínio sobre a versão mais recente dos dados e grava o resultado.
 * Se a regra lançar `RuleError`, nada é gravado e a mensagem chega à tela em `error.message`.
 *
 * Este é o ponto de troca para a API: quando o endpoint existir, a mutação da tela passa a
 * chamar a API em vez de `updateState`, sem mudar os componentes.
 */
export function useStateMutation<TVariables, TResult>(apply: (state: ConectaState, variables: TVariables) => TResult) {
  return useMutation<TResult, Error, TVariables>({
    mutationFn: async (variables) => {
      let result!: TResult;
      updateState((state) => {
        result = apply(state, variables);
      });
      return result;
    },
  });
}

export { RuleError };
