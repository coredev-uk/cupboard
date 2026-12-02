<script lang="ts">
  import type { Draft, PreferenceChange, PreferenceKind, StockChange } from "@shared/api";
  import BackRow from "../components/BackRow.svelte";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import ItemFields from "../components/ItemFields.svelte";
  import LevelTag from "../components/LevelTag.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import { api, errorMessage } from "../lib/api";
  import { categoryLabel, DATE_KIND_LABEL, LOCATION_LABEL, useByInfo } from "../lib/format";
  import { navigate } from "../lib/router.svelte";
  import { drafts, showNotice } from "../lib/store.svelte";

  let { draft }: { draft: Draft } = $props();

  // Edited copies; a correction brings a whole new draft, which remounts this component.
  // svelte-ignore state_referenced_locally
  let changes = $state<StockChange[]>(structuredClone($state.snapshot(draft.changes)));
  // svelte-ignore state_referenced_locally
  let preferences = $state<PreferenceChange[]>(structuredClone($state.snapshot(draft.preferences)));
  let left = $state<string[]>([]);
  let open = $state<string[]>([]);

  let correction = $state("");
  let correcting = $state(false);
  let applying = $state(false);
  let error = $state("");

  const kept = $derived(changes.filter((change) => !left.includes(change.key)));
  const keptPrefs = $derived(preferences.filter((pref) => !left.includes(pref.key)));
  const total = $derived(kept.length + keptPrefs.length);

  function toggle(list: "left" | "open", key: string) {
    const current = list === "left" ? left : open;
    const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    if (list === "left") left = next;
    else open = next;
  }

  const KIND_LABEL: Record<PreferenceKind, string> = { staple: "Staples", dislike: "Dislikes", note: "Notes" };
  const ACTION_LABEL = { add: "New", update: "Update", remove: "Remove" } as const;
  const ACTION_TONE = { add: "tag-info", update: "tag-plain", remove: "tag-bad" } as const;

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });

  function useByText(useBy: string | null): string {
    return useBy ? useByInfo(useBy, today, 3).date : "no date";
  }

  async function correct(event: SubmitEvent) {
    event.preventDefault();
    const said = correction.trim();
    if (!said) return;
    correcting = true;
    error = "";
    try {
      drafts.voice = await api.correctVoice(draft.id, said, {
        changes: $state.snapshot(kept),
        preferences: $state.snapshot(keptPrefs),
      });
    } catch (err) {
      error = errorMessage(err);
      correcting = false;
    }
  }

  async function apply() {
    applying = true;
    error = "";
    try {
      await api.applyVoice(draft.id, {
        changes: $state.snapshot(kept),
        preferences: $state.snapshot(keptPrefs),
      });
      drafts.voice = null;
      showNotice("Stock updated.");
      navigate("/", { replace: true });
    } catch (err) {
      error = errorMessage(err);
      applying = false;
    }
  }

  function cancel() {
    drafts.voice = null;
    navigate("/", { replace: true });
  }
</script>

<div class="page [--page-max:64rem]">
  <BackRow href="/" label="Stock" />
  <PageHeader title="Check this" lead="Here is what Cupboard understood. Nothing changes until you apply." />

  <div class="split">
  <section class="plate a-heard p-3.5" aria-label={draft.source === "receipt" ? "The receipt" : "What you said"}>
    {#each draft.transcript as line, index (index)}
      <p class="{index === 0 ? 'text-[1.0625rem]' : 't-meta mt-2'}">
        {#if index > 0}
          <span class="font-bold">You added:</span> “{line}”
        {:else if draft.source === "receipt"}
          <span class="font-bold">From a receipt:</span> {line}
        {:else}
          “{line}”
        {/if}
      </p>
    {/each}
  </section>

  {#if draft.unclear.length > 0}
    <section class="a-unclear mt-3 rounded-xl border border-rule bg-warn-tint p-3.5 text-warn-ink" aria-label="Not understood">
      <h2 class="mb-1 text-[0.9375rem] font-bold">Cupboard wasn't sure about</h2>
      <ul class="m-0 list-disc pl-5 text-[0.9375rem]">
        {#each draft.unclear as note, index (index)}<li>{note}</li>{/each}
      </ul>
      <p class="mt-1.5 text-[0.9375rem]">Say it again below, or add it by hand on Stock.</p>
    </section>
  {/if}

  <div class="a-changes mt-6 min-w-0 @min-[52rem]:mt-0">
  {#if draft.changes.length === 0 && draft.preferences.length === 0}
    <p class="note-info mt-5">Nothing to change yet. Try saying it a different way below.</p>
  {/if}

  {#if changes.length > 0}
    <section aria-labelledby="changes">
      <h2 id="changes" class="t-section mb-2">Stock</h2>
      <ul class="m-0 grid list-none gap-2.5 p-0">
        {#each changes as change (change.key)}
          {@const dropped = left.includes(change.key)}
          {@const editing = open.includes(change.key)}
          <li class="plate p-3.5 {dropped ? 'opacity-60' : ''}">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="tag {ACTION_TONE[change.action]}">{ACTION_LABEL[change.action]}</span>
                  <span class="text-[1.0625rem] leading-snug font-bold {change.action === 'remove' || dropped ? 'line-through' : ''}">{change.name}</span>
                  {#if change.brand}<span class="t-meta">{change.brand}</span>{/if}
                </div>
              </div>
              {#if dropped}<span class="t-label shrink-0 pt-0.5">Left out</span>{/if}
            </div>

            <div class="mt-2 grid gap-1 text-[0.9375rem]">
              {#if change.action === "remove"}
                <p class="t-meta">Takes it out of stock.</p>
              {:else}
                {#if change.before}
                  {#if change.before.level !== change.level}
                    <p class="flex items-center gap-2"><LevelTag level={change.before.level} /> <span aria-label="becomes">→</span> <LevelTag level={change.level} /></p>
                  {:else}
                    <p class="flex items-center gap-2"><LevelTag level={change.level} /> <span class="t-meta">stays the same</span></p>
                  {/if}
                  {#if change.before.name !== change.name}<p class="t-meta">Renamed from {change.before.name}</p>{/if}
                  {#if (change.before.brand ?? null) !== change.brand}
                    <p class="t-meta">Brand: {change.before.brand ?? "any"} → {change.brand ?? "any"}</p>
                  {/if}
                  {#if change.before.location !== change.location}
                    <p class="t-meta">Moves from {LOCATION_LABEL[change.before.location].toLowerCase()} to {LOCATION_LABEL[change.location].toLowerCase()}</p>
                  {/if}
                  {#if change.before.category !== change.category}
                    <p class="t-meta">Category: {categoryLabel(change.before.category)} → {categoryLabel(change.category)}</p>
                  {/if}
                  {#if change.before.useBy !== change.useBy || change.before.dateKind !== change.dateKind}
                    <p class="t-meta">
                      {DATE_KIND_LABEL[change.before.dateKind]} {useByText(change.before.useBy)} → {DATE_KIND_LABEL[change.dateKind]}
                      {useByText(change.useBy)}
                    </p>
                  {/if}
                {:else}
                  <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <LevelTag level={change.level} />
                    <span class="t-meta">{LOCATION_LABEL[change.location]} · {categoryLabel(change.category)}</span>
                  </p>
                  {#if change.useBy}<p class="t-meta">{DATE_KIND_LABEL[change.dateKind]} {useByText(change.useBy)}</p>{/if}
                {/if}
              {/if}
            </div>

            {#if editing && !dropped && change.action !== "remove"}
              <div class="mt-3.5 border-t border-rule pt-3.5">
                <ItemFields
                  bind:name={change.name}
                  bind:category={change.category}
                  bind:location={change.location}
                  bind:level={change.level}
                  bind:useBy={change.useBy}
                  bind:dateKind={change.dateKind}
                  bind:brand={change.brand}
                  disabled={applying}
                  idPrefix="c-{change.key}"
                />
              </div>
            {/if}

            <div class="mt-3 flex flex-wrap gap-2">
              {#if change.action !== "remove" && !dropped}
                <Button disabled={applying} aria-expanded={editing} aria-label="{editing ? "Done editing" : "Edit"} {change.name}" onclick={() => toggle("open", change.key)}>{editing ? "Done" : "Edit"}</Button>
              {/if}
              <Button variant={dropped ? "secondary" : "quiet"} disabled={applying} aria-label="{dropped ? "Put back" : "Leave out"} {change.name}" onclick={() => toggle("left", change.key)}>
                {dropped ? "Put back" : "Leave out"}
              </Button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if preferences.length > 0}
    <section class="mt-6" aria-labelledby="prefs">
      <h2 id="prefs" class="t-section mb-2">Preferences</h2>
      <ul class="plate rows m-0 list-none overflow-hidden p-0">
        {#each preferences as pref (pref.key)}
          {@const dropped = left.includes(pref.key)}
          <li class="flex items-center justify-between gap-3 px-3.5 py-2 {dropped ? 'opacity-60' : ''}">
            <p class="min-w-0 text-[0.9375rem] {dropped ? 'line-through' : ''}">
              <span class="font-bold">{pref.action === "add" ? "Add to" : "Remove from"} {KIND_LABEL[pref.kind].toLowerCase()}:</span>
              {pref.text}
            </p>
            <Button variant={dropped ? "secondary" : "quiet"} disabled={applying} aria-label="{dropped ? "Put back" : "Leave out"} {pref.text}" onclick={() => toggle("left", pref.key)}>
              {dropped ? "Put back" : "Leave out"}
            </Button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  </div>

  <form class="a-correct mt-6" onsubmit={correct}>
    <label for="correction" class="t-section mb-1 block">Not quite right?</label>
    <p class="t-meta mb-2">Say what to change, for example “no, the rice is nearly gone”.</p>
    <textarea id="correction" class="field" rows="2" bind:value={correction} disabled={correcting || applying} onkeydown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && e.currentTarget.form?.requestSubmit()}></textarea>
    <div class="mt-2.5">
      <Button type="submit" busy={correcting} disabled={!correction.trim() || applying} block>
        {correcting ? "Updating…" : "Correct it"}
      </Button>
    </div>
  </form>

  <div class="sticky-bar a-bar mt-6">
    <div class="ml-auto max-w-160">
      <div class="mb-2"><ErrorNote message={error} /></div>
      <div class="grid grid-cols-[auto_1fr] gap-4">
        <Button variant="quiet" disabled={applying || correcting} onclick={cancel}>Discard</Button>
        <Button variant="primary" busy={applying} disabled={total === 0 || correcting} onclick={apply}>
          {total === 0 ? "Nothing to apply" : `Apply ${total} ${total === 1 ? "change" : "changes"}`}
        </Button>
      </div>
    </div>
  </div>
  </div>
</div>
