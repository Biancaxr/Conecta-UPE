import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Campaign } from "@/data/schema";
import { useDataSource } from "@/data/source";
import { apiJson } from "@/lib/api";

export interface CampaignInput {
  unitId?: string;
  title: string;
  template: string;
  scope: string;
  stage: string;
  course: string;
  period: string;
  subject: string;
  body: string;
  channel: string;
  recipientIds?: string[];
}
export type CampaignRow = Campaign & {
  scheduledAt?: string;
  approvedAt?: string;
  recipientCount: number;
  generatedCount: number;
};
export interface RecipientPreview {
  id: string;
  name: string;
  destination: string;
  subject: string;
  body: string;
  status?: string;
}

export function useCampaigns() {
  const source = useDataSource();
  return useQuery({
    queryKey: ["campaigns"],
    queryFn: async () =>
      (await apiJson<{ items: CampaignRow[] }>("/v1/campaigns")).items,
    enabled: source === "api",
    refetchInterval: 5000,
  });
}

export function useCampaignAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      input,
      scheduledAt,
    }: {
      id?: string;
      action: "save" | "schedule" | "cancel" | "archive";
      input?: CampaignInput;
      scheduledAt?: string;
    }) =>
      apiJson<CampaignRow>(
        action === "save"
          ? id
            ? `/v1/campaigns/${id}`
            : "/v1/campaigns"
          : `/v1/campaigns/${id}/${action}`,
        {
          method: action === "save" && id ? "PUT" : "POST",
          body:
            action === "save"
              ? input
              : action === "schedule"
                ? { scheduledAt }
                : undefined,
        },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["campaigns"] });
      void client.invalidateQueries({ queryKey: ["campaign-recipients"] });
    },
  });
}
