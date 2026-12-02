// Typed client for every route in shared/api.ts. Errors surface the server's `{ error }` message.

import type {
  ApiError,
  CookProposal,
  Draft,
  DraftApply,
  Item,
  ItemCreate,
  ItemPatch,
  LevelChange,
  Meal,
  MealsResponse,
  PendingDraft,
  PreferenceKind,
  Settings,
  SettingsValues,
  ShoppingList,
  StockResponse,
  Suggestions,
  Transcript,
} from "@shared/api";

/** AI calls and Mealie imports are slow; anything past this has gone wrong. */
const TIMEOUT_MS = 90_000;

export class ApiFailure extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiFailure";
    this.status = status;
  }
}

/** A readable sentence for whatever went wrong. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Try again.";
}

/** JSON for objects; a Blob (a recording) goes as it is, typed by its own MIME type. */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const raw = body instanceof Blob;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers:
        body === undefined ? undefined : { "content-type": raw ? body.type : "application/json" },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      signal,
    });
  } catch {
    // WebKit reports a timeout as a plain AbortError, so ask the signal.
    if (signal.aborted) {
      throw new ApiFailure("That took too long. It may still finish: check before trying again.", 0);
    }
    throw new ApiFailure("Can't reach Cupboard. Check your connection, or reload if you were signed out.", 0);
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const message = (data as Partial<ApiError> | null)?.error;
    throw new ApiFailure(message || `Cupboard answered with an error (${res.status}).`, res.status);
  }
  if (data === null) throw new ApiFailure("Cupboard sent an answer that could not be read.", res.status);
  return data as T;
}

const get = <T>(path: string) => request<T>("GET", path);
const post = <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {});
const patch = <T>(path: string, body: unknown) => request<T>("PATCH", path, body);
const put = <T>(path: string, body: unknown) => request<T>("PUT", path, body);
const del = <T>(path: string) => request<T>("DELETE", path);

const key = (lineKey: string) => encodeURIComponent(lineKey);

export const api = {
  // Stock
  stock: () => get<StockResponse>("/stock"),
  createItem: (item: ItemCreate) => post<Item>("/items", item),
  patchItem: (id: number, changes: ItemPatch) => patch<Item>(`/items/${id}`, changes),
  deleteItem: (id: number) => del<{ ok: true }>(`/items/${id}`),
  checkItem: (id: number) => post<Item>(`/items/${id}/checked`),

  // Voice
  voice: (text: string) => post<Draft>("/voice", { text }),
  receipt: (photo: Blob) => post<Draft>("/receipt", photo),
  transcribe: (recording: Blob) => post<Transcript>("/transcribe", recording),
  correctVoice: (id: number, text: string, edited: DraftApply) =>
    post<Draft>(`/voice/${id}/correct`, { text, changes: edited.changes, preferences: edited.preferences }),
  applyVoice: (id: number, apply: DraftApply) => post<{ items: Item[] }>(`/voice/${id}/apply`, apply),
  pendingDraft: () => get<PendingDraft>("/voice"),
  draft: (id: number) => get<Draft>(`/voice/${id}`),
  discardDraft: (id: number) => del<{ ok: true }>(`/voice/${id}`),

  // Suggestions and meals
  suggest: (hint?: string) => post<Suggestions>("/suggest", hint ? { hint } : {}),
  pick: (suggestionId: number, ideaKey: string, plannedFor: string) =>
    post<Meal>(`/suggest/${suggestionId}/pick`, { key: ideaKey, plannedFor }),
  meals: () => get<MealsResponse>("/meals"),
  moveMeal: (id: number, plannedFor: string) => patch<Meal>(`/meals/${id}`, { plannedFor }),
  deleteMeal: (id: number) => del<{ ok: true }>(`/meals/${id}`),

  // Cooking
  cooked: (mealId: number) => post<CookProposal>(`/meals/${mealId}/cooked`),
  correctCooked: (mealId: number, text: string, changes: LevelChange[]) =>
    post<CookProposal>(`/meals/${mealId}/cooked/correct`, { text, changes }),
  applyCooked: (mealId: number, changes: LevelChange[]) =>
    post<{ items: Item[] }>(`/meals/${mealId}/cooked/apply`, { changes }),
  cookedDish: (dish: string) => post<CookProposal>("/cooked", { dish }),
  correctCookedDish: (dish: string, text: string, changes: LevelChange[]) =>
    post<CookProposal>("/cooked/correct", { dish, text, changes }),
  applyCookedDish: (changes: LevelChange[]) => post<{ items: Item[] }>("/cooked/apply", { changes }),

  // Shopping list
  list: () => get<ShoppingList>("/list"),
  matchList: (keys?: string[]) => post<ShoppingList>("/list/match", keys ? { keys } : {}),
  setQuantity: (lineKey: string, quantity: number) => patch<ShoppingList>(`/list/lines/${key(lineKey)}`, { quantity }),
  pinProduct: (lineKey: string, product: { url: string; title?: string; price?: number }) =>
    put<ShoppingList>(`/list/lines/${key(lineKey)}/product`, product),
  chooseProduct: (lineKey: string, url: string) => post<ShoppingList>(`/list/lines/${key(lineKey)}/choose`, { url }),
  bought: (keys: string[]) => post<ShoppingList>("/list/bought", { keys }),
  dropLine: (lineKey: string) => del<ShoppingList>(`/list/lines/${key(lineKey)}`),
  restoreLine: (lineKey: string) => post<ShoppingList>(`/list/lines/${key(lineKey)}/restore`),

  // Settings
  settings: () => get<Settings>("/settings"),
  patchSettings: (values: Partial<SettingsValues>) => patch<Settings>("/settings", values),
  addPreference: (kind: PreferenceKind, text: string) => post<Settings>("/preferences", { kind, text }),
  deletePreference: (id: number) => del<Settings>(`/preferences/${id}`),
};
