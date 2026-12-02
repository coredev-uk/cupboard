<script lang="ts">
  import type { CookProposal, LevelChange } from "@shared/api";
  import BackRow from "../components/BackRow.svelte";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import LevelControl from "../components/Level.svelte";
  import LevelTag from "../components/LevelTag.svelte";
  import Loading from "../components/Loading.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import { api, errorMessage } from "../lib/api";
  import { navigate } from "../lib/router.svelte";
  import { showNotice } from "../lib/store.svelte";

  /** A planned meal, or something cooked that wasn't planned, as the user described it. */
  let { target }: { target: { mealId: number } | { dish: string } } = $props();

  // The page is keyed on its target, so reading it once is enough.
  // svelte-ignore state_referenced_locally
  const mealId = "mealId" in target ? target.mealId : null;
  // svelte-ignore state_referenced_locally
  const dish = "dish" in target ? target.dish : "";
  const calls =
    mealId !== null
      ? {
          propose: () => api.cooked(mealId),
          correct: (said: string, current: LevelChange[]) => api.correctCooked(mealId, said, current),
          apply: (current: LevelChange[]) => api.applyCooked(mealId, current),
        }
      : {
          propose: () => api.cookedDish(dish),
          correct: (said: string, current: LevelChange[]) => api.correctCookedDish(dish, said, current),
          apply: (current: LevelChange[]) => api.applyCookedDish(current),
        };

  let proposal = $state<CookProposal | null>(null);
  let changes = $state<LevelChange[]>([]);
  let loadError = $state("");
  let error = $state("");
  let correction = $state("");
  let correcting = $state(false);
  let applying = $state(false);

  function take(next: CookProposal) {
    proposal = next;
    changes = structuredClone($state.snapshot(next.changes));
  }

  async function load() {
    loadError = "";
    try {
      take(await calls.propose());
    } catch (err) {
      loadError = errorMessage(err);
    }
  }
  load();

  const changed = $derived(changes.filter((change) => change.from !== change.to));

  async function correct(event: SubmitEvent) {
    event.preventDefault();
    const said = correction.trim();
    if (!said) return;
    correcting = true;
    error = "";
    try {
      take(await calls.correct(said, $state.snapshot(changes)));
      correction = "";
    } catch (err) {
      error = errorMessage(err);
    } finally {
      correcting = false;
    }
  }

  async function apply() {
    applying = true;
    error = "";
    try {
      await calls.apply($state.snapshot(changes));
      const dropped = changes.some((change) => change.to !== "plenty" && change.from !== change.to);
      showNotice("Stock updated.", dropped ? { href: "/list", label: "See list" } : null);
      navigate("/cook", { replace: true });
    } catch (err) {
      error = errorMessage(err);
      applying = false;
    }
  }
</script>

<div class="page [--page-max:72rem]">
  <BackRow href="/cook" label="Cook" />
  <PageHeader
    title={proposal ? `Cooked: ${proposal.title}` : "Cooked"}
    lead="Here is what it probably used. Adjust anything that's wrong, then confirm."
  />

  {#if loadError}
    <div class="grid gap-3">
      <ErrorNote message={loadError} />
      <div class="flex flex-wrap gap-2">
        <Button onclick={load}>Try again</Button>
        <a href="/cook" class="btn btn-quiet">Back to Cook</a>
      </div>
    </div>
  {:else if !proposal}
    <Loading rows={3} label="Working out what the meal used" />
  {:else}
    <div class="split">
      <div class="a-changes">
        {#if changes.length === 0}
          <p class="note-info">Nothing from stock was used. You can still confirm.</p>
        {:else}
          <section aria-labelledby="used">
            <div class="mb-2 flex items-baseline justify-between gap-3">
              <h2 id="used" class="t-section">Used from stock</h2>
              <span class="t-count">{changed.length} changing</span>
            </div>
            <ul class="plate rows m-0 list-none overflow-hidden p-0">
              {#each changes as change (change.itemId)}
                <li class="grid items-center gap-x-6 gap-y-3 px-4 py-3.5 @min-[34rem]:grid-cols-[minmax(0,1fr)_17rem]">
                  <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 @min-[34rem]:flex-col @min-[34rem]:items-start @min-[34rem]:justify-start">
                    <span class="cap inline-block text-[1.0625rem] leading-snug font-bold">{change.name}</span>
                    {#if change.from !== change.to}
                      <span class="flex items-center gap-2"><LevelTag level={change.from} /> <span aria-label="becomes">→</span> <LevelTag level={change.to} /></span>
                    {:else}
                      <span class="t-meta">stays <LevelTag level={change.to} /></span>
                    {/if}
                  </div>
                  <LevelControl
                    value={change.to}
                    label="New level of {change.name}"
                    disabled={applying}
                    onchange={(level) => (change.to = level)}
                  />
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      </div>

      <form class="plate a-correct p-4 @min-[52rem]/main:mt-0" onsubmit={correct}>
        <label for="correction" class="t-section mb-1 block">Not quite right?</label>
        <p class="t-meta mb-3">For example “I used the whole bag of spinach”.</p>
        <textarea id="correction" class="field" rows="2" bind:value={correction} disabled={correcting || applying} onkeydown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && e.currentTarget.form?.requestSubmit()}></textarea>
        <div class="mt-2.5">
          <Button type="submit" block busy={correcting} disabled={!correction.trim() || applying}>
            {correcting ? "Updating…" : "Correct it"}
          </Button>
        </div>
      </form>

      <div class="sticky-bar a-bar">
        <div class="grid gap-3">
          <ErrorNote message={error} />
          <Button
            variant="primary"
            class="w-full @min-[40rem]/main:ml-auto @min-[40rem]/main:w-auto @min-[40rem]/main:min-w-72"
            busy={applying}
            disabled={correcting}
            onclick={apply}
          >
            {changed.length === 0 ? "Confirm, no changes" : `Confirm ${changed.length} ${changed.length === 1 ? "change" : "changes"}`}
          </Button>
        </div>
      </div>
    </div>
  {/if}
</div>
