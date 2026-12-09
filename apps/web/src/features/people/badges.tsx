import { Badge } from '@/components/ui/badge';

const stageVariant: Record<string, 'warning' | 'success' | 'info' | 'muted'> = {
  'Pré-ingresso': 'warning',
  'Vínculo ativo': 'success',
  'Pós-graduação': 'info',
  Egresso: 'muted',
};

export const StageBadge = ({ stage }: { stage: string }) => <Badge variant={stageVariant[stage] ?? 'muted'}>{stage}</Badge>;
export const TypeBadge = ({ type }: { type: string }) => <Badge variant="outline">{type}</Badge>;
export const ContactBadge = ({ personal }: { personal?: string }) =>
  personal ? <Badge variant="success">Atualizado</Badge> : <Badge variant="warning">Pendente</Badge>;
