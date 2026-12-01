<script lang="ts">
  import type { ShoppingList } from "@shared/api";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import Icon from "../components/Icon.svelte";
  import ListLine from "../components/ListLine.svelte";
  import Loading from "../components/Loading.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import { api, errorMessage } from "../lib/api";
  import { categoryLabel, pounds } from "../lib/format";
  import { showNotice } from "../lib/store.svelte";

  let list = $state<ShoppingList | null>(null);
  let loadError = $state("");
  let error = $state("");
  const TICKS = "cupboard-ticked";
  let ticked = $state<string[]>(readTicks());

  // Ticks survive leaving the screen and reloads, so an interruption in the shop doesn't lose them.
  function readTicks(): string[] {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(TICKS) ?? "[]");
      return Array.isArray(stored) ? stored.filter((key): key is string => typeof key === "string") : [];
    } catch {
      return [];
    }
  }

  $effect(() => {
    try {
      localStorage.setItem(TICKS, JSON.stringify(ticked));
    } catch {
      // Private mode: ticks last for this visit only.
    }
  });
  let finding = $state(false);
  let buying = $state(false);

  async function load() {
    loadError = "";
    try {
      take(await api.list());
    } catch (err) {
      loadError = errorMessage(err);
    }
  }
  load();

  function take(next: ShoppingList) {
    list = next;
    const keys = new Set(next.groups.flatMap((group) => group.lines.map((line) => line.key)));
    ticked = ticked.filter((key) => keys.has(key));
  }

  const lines = $derived(list ? list.groups.flatMap((group) => group.lines) : []);
  const pending = $derived(lines.some((line) => line.match === "pending"));
  const unmatched = $derived(lines.filter((line) => line.match === "none" || line.match === "not-found").length);

  // Lookups run in the background on the server; keep asking until none are pending.
  $effect(() => {
    if (!pending) return;
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        take(await api.list());
      } catch {
        // Keep the list on screen and try again on the next tick.
      } finally {
        busy = false;
      }
    }, 2000);
    return () => clearInterval(timer);
  });

  async function findAll() {
    finding = true;
    error = "";
    try {
      take(await api.matchList());
    } catch (err) {
      error = errorMessage(err);
    } finally {
      finding = false;
    }
  }

  async function bought() {
    buying = true;
    error = "";
    try {
      const keys = $state.snapshot(ticked);
      const restore = lines
        .filter((line) => keys.includes(line.key) && line.source === "stock" && line.level && line.key.startsWith("item:"))
        .map((line) => ({ id: Number(line.key.slice(5)), level: line.level! }));
      take(await api.bought(keys));
      ticked = [];
      showNotice(
        `Marked ${keys.length} as bought.`,
        null,
        restore.length > 0
          ? {
              label: "Undo",
              run: async () => {
                try {
                  await Promise.all(restore.map((item) => api.patchItem(item.id, { level: item.level })));
                  take(await api.list());
                } catch (err) {
                  error = errorMessage(err);
                }
              },
            }
          : null,
      );
    } catch (err) {
      error = errorMessage(err);
    } finally {
      buying = false;
    }
  }

  function tick(key: string, on: boolean) {
    ticked = on ? [...ticked, key] : ticked.filter((k) => k !== key);
  }
</script>

<div class="page [--page-max:72rem]">
  <PageHeader title="List" lead={list ? `What to buy at ${list.shop.name}. Prices are estimates.` : "What to buy. Prices are estimates."}>
    {#snippet actions()}
      {#if list && lines.length > 0}
        <Button busy={finding} disabled={unmatched === 0 || pending} onclick={findAll}>
          <Icon name="search" size={18} /> Find products
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <ErrorNote message={error} />

  {#if loadError}
    <div class="grid gap-3">
      <ErrorNote message={loadError} />
      <Button onclick={load}>Try again</Button>
    </div>
  {:else if !list}
    <Loading rows={3} height="h-24" label="Loading the list" />
  {:else if lines.length === 0}
    <section class="plate p-5 text-center">
      <h2 class="t-section">Nothing to buy</h2>
      <p class="t-meta mx-auto mt-1.5 max-w-[34ch]">
        Items marked low or gone, and what a planned meal needs, show up here with a product link and price from {list.shop.name}.
      </p>
    </section>
  {:else}
    <div class="list-split">
      <div class="min-w-0">
        {#each list.groups as group (group.category)}
          <section class="mb-6" aria-labelledby="cat-{group.category}">
            <h2 id="cat-{group.category}" class="t-section mb-2 flex items-baseline justify-between gap-2">
              <span>{categoryLabel(group.category)}</span>
              <span class="t-label">{group.lines.some((line) => line.product?.price != null) ? pounds(group.subtotal) : "No prices yet"}</span>
            </h2>
            <ul class="plate rows m-0 list-none overflow-hidden p-0">
              {#each group.lines as line (line.key)}
                <ListLine {line} shop={list.shop.name} ticked={ticked.includes(line.key)} ontick={(on) => tick(line.key, on)} onlist={take} />
              {/each}
            </ul>
          </section>
        {/each}
      </div>

      <div class="list-total">
        <div class="min-w-0">
          <p class="t-label">Estimated total</p>
          <p class="text-[1.5rem] leading-none font-bold">{pounds(list.total)}</p>
          {#if list.unpriced > 0}
            <p class="t-meta mt-1">{list.unpriced} without a price</p>
          {/if}
        </div>
        <Button variant="primary" busy={buying} disabled={ticked.length === 0} onclick={bought}>
          {ticked.length === 0 ? "Tick what you've bought" : `Mark ${ticked.length} as bought`}
        </Button>
      </div>
    </div>
  {/if}
</div>
