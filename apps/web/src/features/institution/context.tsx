import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useLocation } from "react-router";
import { apiJson } from "@/lib/api";
import { useSession } from "@/features/auth/session";
import { useDataSource } from "@/data/source";

export interface Unit {
  id: string;
  name: string;
  is_default: boolean;
}
export const DEFAULT_UNIT = "00000000-0000-0000-0000-000000000001";
interface ContextData {
  units: Unit[];
  courses: string[];
  directoryScope: string;
  role: string;
}
const UnitContext = createContext<{
  unitId: string;
  setUnitId: (id: string) => void;
  units: Unit[];
  courses: string[];
  loading: boolean;
  error?: string;
}>({
  unitId: DEFAULT_UNIT,
  setUnitId: () => {},
  units: [],
  courses: [],
  loading: false,
});

export function InstitutionProvider({ children }: { children: ReactNode }) {
  const session = useSession(),
    location = useLocation();
  const userId =
    session.data?.mode === "authenticated" ? session.data.user.id : "demo";
  const [selected, setSelected] = useState(DEFAULT_UNIT);
  const query = useQuery({
    queryKey: ["institution-context", userId],
    queryFn: () => apiJson<ContextData>("/v1/institution/context"),
    enabled: session.data?.mode === "authenticated",
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const units = (!query.isError ? query.data?.units : undefined) ?? [
    { id: DEFAULT_UNIT, name: "Universidade de Pernambuco", is_default: true },
  ];
  const unitId = units.some((u) => u.id === selected) ? selected : DEFAULT_UNIT;
  useEffect(() => {
    setSelected(DEFAULT_UNIT);
  }, [userId]);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("unidade");
    if (id && query.data?.units.some((u) => u.id === id)) setSelected(id);
  }, [location.search, query.data]);
  return (
    <UnitContext.Provider
      value={{
        unitId,
        setUnitId: setSelected,
        units,
        courses: query.data?.courses ?? [],
        loading: query.isFetching,
        error: query.error?.message,
      }}
    >
      {children}
    </UnitContext.Provider>
  );
}
export const useInstitution = () => useContext(UnitContext);
export function useInstitutionQuery<T>(
  resource: string,
  params: Record<string, string> = {},
  enabled = true,
) {
  const { unitId } = useInstitution(),
    source = useDataSource();
  const query = new URLSearchParams({ unitId, ...params }).toString();
  const result = useQuery({
    queryKey: ["institution", resource, unitId, params],
    queryFn: () => apiJson<T>(`/v1/institution/${resource}?${query}`),
    enabled: source === "api" && enabled,
    refetchInterval: resource.endsWith("/audience") ? 10000 : false,
    refetchOnWindowFocus: true,
  });
  // Uma resposta negada nunca deixa os dados anteriores visíveis no painel.
  return {...result,data:result.isError?undefined:result.data};
}
export function useInstitutionMutation<T = unknown>() {
  const client = useQueryClient();
  return useMutation<
    T,
    Error,
    { path: string; body?: unknown; method?: string }
  >({
    mutationFn: ({ path, body, method = "POST" }) =>
      apiJson<T>(path, { method, body }),
    onSuccess: () => {
      for (const key of [
        "institution",
        "institution-context",
        "person-workspace",
        "campaigns",
        "tasks",
        "people",
        "calendar-events",
      ])
        void client.invalidateQueries({ queryKey: [key] });
    },
  });
}
