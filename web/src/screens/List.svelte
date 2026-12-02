<script lang="ts">
  import type { ListLine as Line, ShoppingList } from "@shared/api";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import Icon from "../components/Icon.svelte";
  import ListLine from "../components/ListLine.svelte";
  import Loading from "../components/Loading.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import { api, errorMessage } from "../lib/api";
  import { pounds } from "../lib/format";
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

  // The last product link opened, so coming back from the shop can ask whether it went in the basket.
  // Kept in session storage too: iOS may reload the page while the shop is in front.
  const VISIT = "cupboard-visit";
  const VISIT_WINDOW = 30 * 60 * 1000;
  const stored = readVisit();
  let visit = $state<{ key: string; at: number } | null>(stored);
  // True once the page has been away since the link was opened (or was reloaded with a visit stored).
  let away = stored !== null;
  let returned = $state(stored !== null);

  function readVisit(): { key: string; at: number } | null {
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(VISIT) ?? "null");
      if (stored && typeof stored === "object" && "key" in stored && "at" in stored) {
        const { key, at } = stored;
        if (typeof key === "string" && typeof at === "number" && Date.now() - at <= VISIT_WINDOW) return { key, at };
      }
    } catch {
      // No session storage: the prompt then only works until the page reloads.
    }
    return null;
  }

  function noteVisit(key: string) {
    visit = { key, at: Date.now() };
    away = false;
    returned = false;
    try {
      sessionStorage.setItem(VISIT, JSON.stringify(visit));
    } catch {
      // Memory only.
    }
  }

  function clearVisit() {
    visit = null;
    away = false;
    returned = false;
    try {
      sessionStorage.removeItem(VISIT);
    } catch {
      // Memory only.
    }
  }

  function leave() {
    if (visit) away = true;
  }

  function back() {
    if (!visit || !away || document.visibilityState === "hidden") return;
    if (Date.now() - visit.at > VISIT_WINDOW) clearVisit();
    else returned = true;
  }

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

  const tickedSet = $derived(new Set(ticked));
  const inBasket = $derived(lines.filter((line) => tickedSet.has(line.key)));
  const lacksProduct = (line: Line) => line.match === "none" || line.match === "not-found";
  // Lines with no product need you first; the rest stay in category order.
  const toAdd = $derived.by(() => {
    const left = lines.filter((line) => !tickedSet.has(line.key));
    return [...left.filter(lacksProduct), ...left.filter((line) => !lacksProduct(line))];
  });

  const lineTotal = (line: Line) => (line.product?.price != null ? line.product.price * line.quantity : null);
  const sum = (items: Line[]) => items.reduce((all, line) => all + (lineTotal(line) ?? 0), 0);
  const basketTotal = $derived(sum(inBasket));
  const leftTotal = $derived(sum(toAdd));
  const leftPriced = $derived(toAdd.some((line) => lineTotal(line) !== null));

  // A line only gets the prompt while it is still untouched and the visit is recent.
  const promptKey = $derived(
    returned && visit && lines.some((line) => line.key === visit!.key && !tickedSet.has(line.key)) ? visit.key : null,
  );

  const today = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(new Date());

  const findLabel = $derived(
    unmatched === 0 ? "Find products" : unmatched === 1 ? "Find a product for 1 line" : `Find products for ${unmatched} lines`,
  );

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
    if (on && visit?.key === key) clearVisit();
  }
</script>

<svelte:window onblur={leave} onfocus={back} />
<svelte:document onvisibilitychange={() => (document.visibilityState === "hidden" ? leave() : back())} />

<div class="page [--page-max:82rem]">
  <PageHeader title="List" lead={list ? `For ${list.shop.name}. Prices are estimates.` : "Prices are estimates."}>
    {#snippet actions()}
      {#if list && lines.length > 0}
        <Button
          busy={finding}
          disabled={unmatched === 0 || pending}
          aria-label={findLabel}
          class="@max-[38.75rem]/main:w-11 @max-[38.75rem]/main:px-0"
          onclick={findAll}
        >
          <Icon name="search" size={18} />
          <span class="@max-[38.75rem]/main:hidden">{findLabel}</span>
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
    <section class="plate list-progress" aria-label="Progress">
      <p>
        <b class="t-figure block @max-[38.75rem]/main:text-[1.75rem]">{inBasket.length} of {lines.length}</b>
        <span class="t-meta">in the basket</span>
      </p>
      <div class="list-strip" style:--cells={lines.length} aria-hidden="true">
        {#each lines as line, i (line.key)}
          <i class:done={i < inBasket.length}>
            {#if i < inBasket.length}<Icon name="check" size={14} />{/if}
          </i>
        {/each}
      </div>
      <p class="list-amount">
        <b>{pounds(basketTotal)} of {pounds(list.total)}</b>
        <span class="t-meta">
          {#if list.unpriced > 0}
            {list.unpriced} {list.unpriced === 1 ? "line has" : "lines have"} no price
          {:else}
            Estimated
          {/if}
        </span>
      </p>
    </section>

    <div class="list-lanes">
      <section aria-labelledby="list-to-add">
        <h2 id="list-to-add" class="t-section mb-2.5 flex items-baseline justify-between gap-3">
          <span>To add</span>
          <span class="t-label">{toAdd.length} left{leftPriced ? ` · ${pounds(leftTotal)}` : ""}</span>
        </h2>
        {#if toAdd.length === 0}
          <p class="plate t-meta p-5 text-center">Everything is in the basket.</p>
        {:else}
          <ul class="plate rows m-0 list-none overflow-hidden p-0">
            {#each toAdd as line (line.key)}
              <ListLine
                {line}
                shop={list.shop.name}
                ticked={false}
                ontick={(on) => tick(line.key, on)}
                onlist={take}
                prompt={promptKey === line.key}
                onvisit={() => noteVisit(line.key)}
                ondismiss={clearVisit}
                onconfirm={() => tick(line.key, true)}
              />
            {/each}
          </ul>
        {/if}
      </section>

      <section class="plate list-basket" aria-label="In the basket">
        <div class="list-basket-head">
          <h2 class="t-section">In the basket</h2>
          {#if inBasket.length > 0}
            <span class="stamp" aria-hidden="true">{inBasket.length} · {pounds(basketTotal)}<small>{today}</small></span>
          {/if}
        </div>
        {#if inBasket.length === 0}
          <p class="t-meta px-4 py-5">Nothing yet. Tick a line when it is in your basket.</p>
        {:else}
          <ul class="m-0 list-none p-0">
            {#each inBasket as line (line.key)}
              {@const total = lineTotal(line)}
              <li>
                <label class="grid size-11 place-items-center">
                  <input type="checkbox" class="check" checked onchange={() => tick(line.key, false)} aria-label="Bought {line.name}" />
                </label>
                <div class="min-w-0">
                  <p class="text-ink2 font-bold">{line.name}</p>
                  {#if line.product}<p class="t-meta truncate">{line.product.title}</p>{/if}
                </div>
                <span class="text-ink2">{#if total !== null}{pounds(total)}{:else}<span class="t-meta">No price</span>{/if}</span>
              </li>
            {/each}
          </ul>
        {/if}
        <div class="list-basket-foot">
          <Button
            variant={inBasket.length > 0 && !promptKey ? "primary" : "secondary"}
            block
            class="min-h-12"
            busy={buying}
            disabled={inBasket.length === 0}
            onclick={bought}
          >
            {inBasket.length === 0 ? "Tick what is in the basket" : `Mark ${inBasket.length} as bought`}
          </Button>
          <p class="t-meta text-balance">Low and gone go back to plenty. Meal ingredients are done.</p>
        </div>
      </section>
    </div>
  {/if}
</div>
