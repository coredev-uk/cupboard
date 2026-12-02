// State that has to outlive a screen: the draft being confirmed, the ideas being waited on, the notice.

import type { Draft, Meal, Suggestions } from "@shared/api";
import { api, errorMessage } from "./api";

/**
 * The update being checked. The server keeps it for a day, so Stock asks for it again
 * (`api.pendingDraft`) and the check screen fetches it by id after a reload.
 */
export const drafts = $state<{ voice: Draft | null }>({ voice: null });

export interface NoticeAction {
  label: string;
  run: () => void | Promise<void>;
}

export const notice = $state<{
  message: string;
  link: { href: string; label: string } | null;
  action: NoticeAction | null;
  id: number;
  at: number;
}>({
  message: "",
  link: null,
  action: null,
  id: 0,
  at: 0,
});

let noticeTimer: ReturnType<typeof setTimeout> | undefined;

export function showNotice(
  message: string,
  link: { href: string; label: string } | null = null,
  action: NoticeAction | null = null,
): void {
  notice.message = message;
  notice.link = link;
  notice.action = action;
  notice.id += 1;
  notice.at = Date.now();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(clearNotice, action ? 9000 : 7000);
}

export function clearNotice(): void {
  clearTimeout(noticeTimer);
  notice.message = "";
  notice.link = null;
  notice.action = null;
}

// ── Suggestions: slow, so they run here and survive moving between tabs ──────────────────────

export const cookState = $state<{
  hint: string;
  pending: boolean;
  error: string;
  suggestions: Suggestions | null;
  /** Idea key to the planned meal it became. */
  picked: Record<string, number>;
  picking: string | null;
  pickError: string;
}>({ hint: "", pending: false, error: "", suggestions: null, picked: {}, picking: null, pickError: "" });

export async function suggest(): Promise<void> {
  if (cookState.pending) return;
  cookState.pending = true;
  cookState.error = "";
  try {
    cookState.suggestions = await api.suggest(cookState.hint.trim() || undefined);
    cookState.picked = {};
    cookState.pickError = "";
  } catch (err) {
    cookState.error = errorMessage(err);
  } finally {
    cookState.pending = false;
  }
}

export async function pickIdea(ideaKey: string, plannedFor: string): Promise<Meal | null> {
  const suggestions = cookState.suggestions;
  if (!suggestions || cookState.picking) return null;
  cookState.picking = ideaKey;
  cookState.pickError = "";
  try {
    const meal = await api.pick(suggestions.id, ideaKey, plannedFor);
    cookState.picked[ideaKey] = meal.id;
    return meal;
  } catch (err) {
    cookState.pickError = errorMessage(err);
    return null;
  } finally {
    cookState.picking = null;
  }
}
