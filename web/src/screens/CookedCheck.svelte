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

  let { mealId }: { mealId: number } = $props();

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
      take(await api.cooked(mealId));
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
      take(await api.correctCooked(mealId, said, $state.snapshot(changes)));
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
      await api.applyCooked(mealId, $state.snapshot(changes));
      const dropped = changes.some((change) => change.to !== "plenty" && change.from !== change.to);
      showNotice("Stock updated.", dropped ? { href: "/list", label: "See list" } : null);
      navigate("/cook", { replace: true });
    } catch (err) {
      error = errorMessage(err);
      applying = false;
    }
  }
</script>

<div class="page [--page-max:64rem]">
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
    <div class="a-changes min-w-0">
    {#if changes.length === 0}
      <p class="note-info">Nothing from stock was used. You can still confirm.</p>
    {:else}
      <ul class="plate rows m-0 list-none overflow-hidden p-0">
        {#each changes as change (change.itemId)}
          <li class="px-3.5 py-3">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span class="text-[1.0625rem] font-bold">{change.name}</span>
              {#if change.from !== change.to}
                <span class="flex items-center gap-2"><LevelTag level={change.from} /> <span aria-label="becomes">→</span> <LevelTag level={change.to} /></span>
              {:else}
                <span class="t-meta">stays <LevelTag level={change.to} /></span>
              {/if}
            </div>
            <div class="max-w-sm">
              <LevelControl
                value={change.to}
                label="New level of {change.name}"
                disabled={applying}
                onchange={(level) => (change.to = level)}
              />
            </div>
          </li>
        {/each}
      </ul>
    {/if}

    </div>

    <form class="a-correct mt-6 @min-[52rem]:mt-0" onsubmit={correct}>
      <label for="correction" class="t-section mb-1 block">Not quite right?</label>
      <p class="t-meta mb-2">For example “I used the whole bag of spinach”.</p>
      <textarea id="correction" class="field" rows="2" bind:value={correction} disabled={correcting || applying} onkeydown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && e.currentTarget.form?.requestSubmit()}></textarea>
      <div class="mt-2.5">
        <Button type="submit" block busy={correcting} disabled={!correction.trim() || applying}>
          {correcting ? "Updating…" : "Correct it"}
        </Button>
      </div>
    </form>

    <div class="sticky-bar a-bar mt-6">
      <div class="ml-auto max-w-160">
        <div class="mb-2"><ErrorNote message={error} /></div>
        <Button variant="primary" block busy={applying} disabled={correcting} onclick={apply}>
          {changed.length === 0 ? "Confirm, no changes" : `Confirm ${changed.length} ${changed.length === 1 ? "change" : "changes"}`}
        </Button>
      </div>
    </div>
    </div>
  {/if}
</div>
