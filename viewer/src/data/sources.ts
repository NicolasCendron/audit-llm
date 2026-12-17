import { useEffect, useSyncExternalStore } from "react";
import rawSeeds from "virtual:audit/seeds";
import rawSources from "virtual:audit/sources";
import type { SeedEdit, SourceIndex } from "../types";

/*
 * Código auditado bajo demanda: el índice (virtual:audit/sources) trae solo los nombres; el texto
 * de cada fichero es un import dinámico que se resuelve al abrirlo. El plugin lo lee directamente
 * de projects/<p>/ (y aplica projects/seeds/<p>.yaml para la variante sembrada).
 */

const index = rawSources as SourceIndex;

const key = (p: string, v: string, f: string) => `${p}\u0000${v}\u0000${f}`;

const cache = new Map<string, string | null>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const loaderOf = (p: string, v: string, f: string) => index[p]?.[v]?.[f] ?? null;

/** Todos los ficheros auditados de un proyecto y variante. */
export const listFiles = (p: string, v: string): string[] => Object.keys(index[p]?.[v] ?? {});

function request(p: string, v: string, f: string) {
  const k = key(p, v, f);
  const load = loaderOf(p, v, f);
  if (!load || cache.has(k) || loading.has(k)) return;
  loading.add(k);
  load()
    .then((m) => cache.set(k, m.default))
    .catch(() => cache.set(k, null))
    .finally(() => {
      loading.delete(k);
      emit();
    });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * Texto de un fichero auditado.
 * `string` = cargado · `undefined` = cargando · `null` = no disponible.
 */
export function useSource(p: string, v: string, f: string): string | null | undefined {
  const k = key(p, v, f);
  const text = useSyncExternalStore(subscribe, () =>
    cache.has(k) ? cache.get(k) : loaderOf(p, v, f) ? undefined : null,
  );
  useEffect(() => request(p, v, f), [p, v, f]);
  return text;
}

/** Fragmento original → sembrado de un defecto (projects/seeds/<p>.yaml), o null si no está. */
export const seedEdit = (p: string, id: string): SeedEdit | null =>
  (rawSeeds as Record<string, Record<string, SeedEdit>>)[p]?.[id] ?? null;
