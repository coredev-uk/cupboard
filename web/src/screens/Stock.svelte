<script lang="ts">
  import {
    CHECK_AFTER_DAYS,
    LOCATIONS,
    type Item,
    type Level,
    type Location,
    type Meal,
    type ShoppingList,
    type StockResponse,
  } from "@shared/api";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import Icon from "../components/Icon.svelte";
  import ItemSheet from "../components/ItemSheet.svelte";
  import LevelControl from "../components/Level.svelte";
  import Loading from "../components/Loading.svelte";
  import UseBy from "../components/UseBy.svelte";
  import ReceiptButton from "../components/ReceiptButton.svelte";
  import VoiceBox from "../components/VoiceBox.svelte";
  import { api, errorMessage } from "../lib/api";
  import { agoLabel, categoryLabel, daysSince, dinnerLabel, LEVEL_LABEL, LOCATION_LABEL, pounds, useByInfo } from "../lib/format";
  import { roving } from "../lib/roving";
  import { drafts, showNotice } from "../lib/store.svelte";

  let data = $state<StockResponse | null>(null);
  let loadError = $state("");
  let rowError = $state("");
  let filter = $state<"all" | Location>("all");
  let text = $state("");
  let query = $state("");
  // The side panel only; if the list can't be fetched, the panel is left out.
  let list = $state<ShoppingList | null>(null);

  let sheetOpen = $state(false);
  let editing = $state<Item | null>(null);

  async function load() {
    loadError = "";
    try {
      data = await api.stock();
    } catch (err) {
      loadError = errorMessage(err);
    }
  }
  load();

  api
    .list()
    .then((next) => (list = next))
    .catch(() => {});

  // An update said earlier (on this device or another, or before iOS reloaded the app) and not yet checked.
  api.pendingDraft().then(
    ({ draft }) => (drafts.voice = draft),
    () => {},
  );

  // ── A planned dinner whose day has passed: did it happen? ──────────────────────────────────
  let meals = $state<Meal[]>([]);
  let mealsToday = $state("");
  let mealBusy = $state<"move" | "remove" | null>(null);
  let mealError = $state("");
  let confirmRemoveMeal = $state(false);

  api.meals().then(
    (response) => {
      meals = response.meals;
      mealsToday = response.today;
    },
    () => {},
  );

  // Soonest day first, so the last past one is the most recent.
  const missedMeal = $derived(meals.filter((meal) => meal.plannedFor < mealsToday).at(-1) ?? null);
  const missedWhen = $derived.by(() => {
    if (!missedMeal) return "";
    const label = dinnerLabel(missedMeal.plannedFor, mealsToday);
    return label === "Last night" ? "last night" : `on ${label}`;
  });

  async function moveMissed(meal: Meal) {
    mealBusy = "move";
    mealError = "";
    try {
      const moved = await api.moveMeal(meal.id, mealsToday);
      meals = meals.map((m) => (m.id === moved.id ? moved : m)).sort((a, b) => a.plannedFor.localeCompare(b.plannedFor));
      showNotice(`${meal.title} is now planned for tonight.`);
    } catch (err) {
      mealError = errorMessage(err);
    } finally {
      mealBusy = null;
    }
  }

  async function removeMissed(meal: Meal) {
    mealBusy = "remove";
    mealError = "";
    try {
      await api.deleteMeal(meal.id);
      meals = meals.filter((m) => m.id !== meal.id);
      confirmRemoveMeal = false;
      showNotice(`Took ${meal.title} off Planned.`);
    } catch (err) {
      mealError = errorMessage(err);
    } finally {
      mealBusy = null;
    }
  }

  // ── Levels ─────────────────────────────────────────────────────────────────────────────────
  // Quick taps overlap; only the latest one may settle the row.
  const latest = new Map<number, number>();
  // Set to gone on this visit: it stays where it was until the next one, so a tap never makes a row jump away.
  let goneHere = $state<number[]>([]);

  async function setLevel(item: Item, level: Level) {
    const previous = item.level;
    const ticket = (latest.get(item.id) ?? 0) + 1;
    latest.set(item.id, ticket);
    item.level = level;
    if (level === "gone" && !goneHere.includes(item.id)) goneHere.push(item.id);
    rowError = "";
    try {
      const saved = await api.patchItem(item.id, { level });
      if (latest.get(item.id) !== ticket) return;
      item.level = saved.level;
      item.updatedAt = saved.updatedAt;
      showNotice(`${item.name} is now ${LEVEL_LABEL[saved.level].toLowerCase()}.`, null, {
        label: "Undo",
        run: async () => {
          try {
            await api.patchItem(item.id, { level: previous });
          } catch (err) {
            showNotice(`Couldn't undo. ${errorMessage(err)}`);
          }
          await load();
        },
      });
    } catch (err) {
      if (latest.get(item.id) !== ticket) return;
      item.level = previous;
      const message = `${item.name} didn't change. ${errorMessage(err)}`;
      rowError = message;
      // The error box is at the top of the page; say it where you're looking too.
      showNotice(message);
    }
  }

  /** From "Not checked lately": the level it is at now, changed or not. */
  async function check(item: Item, level: Level) {
    if (level !== item.level) return setLevel(item, level);
    rowError = "";
    try {
      item.updatedAt = (await api.checkItem(item.id)).updatedAt;
    } catch (err) {
      const message = `Couldn't mark ${item.name} as checked. ${errorMessage(err)}`;
      rowError = message;
      showNotice(message);
    }
  }

  function edit(item: Item | null) {
    editing = item;
    sheetOpen = true;
  }

  function saved() {
    sheetOpen = false;
    load();
  }

  function isUseSoon(item: Item): boolean {
    return (
      !!item.useBy && item.level !== "gone" && useByInfo(item.useBy, data!.today, data!.useSoonDays).state !== "later"
    );
  }

  const found = $derived(
    data ? data.items.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase())) : [],
  );
  const visible = $derived(filter === "all" ? found : found.filter((item) => item.location === filter));
  const counts = $derived({
    all: found.length,
    fridge: found.filter((item) => item.location === "fridge").length,
    freezer: found.filter((item) => item.location === "freezer").length,
    cupboard: found.filter((item) => item.location === "cupboard").length,
  });
  // Soonest first; the whole kitchen, narrowed only by the search.
  const useSoon = $derived(
    found.filter(isUseSoon).sort((a, b) => (a.useBy ?? "").localeCompare(b.useBy ?? "") || a.name.localeCompare(b.name)),
  );

  // Gone items fold away at the end of their place; a search shows everything it finds.
  let openGone = $state<Location[]>([]);
  const groups = $derived(
    LOCATIONS.map((location) => {
      const items = visible.filter((item) => item.location === location);
      const folded = (item: Item) => item.level === "gone" && !goneHere.includes(item.id) && !query.trim();
      return {
        location,
        count: items.length,
        shown: items.filter((item) => !folded(item)),
        gone: items.filter(folded),
      };
    }).filter((group) => group.count > 0),
  );

  function toggleGone(location: Location) {
    openGone = openGone.includes(location) ? openGone.filter((l) => l !== location) : [...openGone, location];
  }

  // Not changed or checked for a while, oldest first; what's in Use soon is already in front of you.
  const CHECKS_SHOWN = 5;
  let showAllChecks = $state(false);
  const notChecked = $derived(
    data
      ? found
          .filter(
            (item) =>
              item.level !== "gone" &&
              !isUseSoon(item) &&
              daysSince(item.updatedAt, data!.today) >= CHECK_AFTER_DAYS[item.location],
          )
          .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
      : [],
  );
  const checksShown = $derived(showAllChecks ? notChecked : notChecked.slice(0, CHECKS_SHOWN));

  const summary = $derived.by(() => {
    if (!data || data.items.length === 0) return null;
    return {
      items: data.items.length,
      low: data.items.filter((item) => item.level === "low").length,
      gone: data.items.filter((item) => item.level === "gone").length,
      soon: data.items.filter(isUseSoon).length,
    };
  });

  const listLines = $derived.by(() => {
    if (!list) return null;
    const lines = list.groups.flatMap((group) => group.lines);
    return {
      count: lines.length,
      stock: lines.filter((line) => line.source === "stock").length,
      meals: lines.filter((line) => line.source === "meal").length,
    };
  });

  const listMeta = $derived.by(() => {
    if (!list || !listLines) return "";
    const parts: string[] = [];
    if (listLines.stock) parts.push(`${listLines.stock} low or gone`);
    if (listLines.meals) parts.push(`${listLines.meals} for planned meals`);
    let meta = parts.length ? `${parts.join(", ")}.` : "Nothing is low or gone.";
    if (list.total > 0) {
      meta += ` About ${pounds(list.total)} at ${list.shop.name}`;
      if (list.unpriced) meta += `, ${list.unpriced} ${list.unpriced === 1 ? "line" : "lines"} without a price`;
      meta += ".";
    }
    return meta;
  });

  const filterOptions = [
    { value: "all" as const, label: "All" },
    ...LOCATIONS.map((value) => ({ value, label: LOCATION_LABEL[value] })),
  ];

  const hasSide = $derived(
    !!data && data.items.length > 0 && (useSoon.length > 0 || notChecked.length > 0 || !!listLines),
  );
</script>

{#snippet row(item: Item)}
  <li class="srow">
    <button type="button" class="srow-name" onclick={() => edit(item)}>
      <span class="srow-title" data-gone={item.level === "gone" ? "" : undefined}>
        <span class="sr-only">Edit </span><span class="cap inline-block">{item.name}</span>
      </span>
      <span class="t-meta block">
        {item.brand ? `${item.brand} · ` : ""}{categoryLabel(item.category)}
      </span>
    </button>
    <div class="srow-date">
      {#if item.useBy && data && item.level !== "gone"}
        <UseBy useBy={item.useBy} dateKind={item.dateKind} today={data.today} soonDays={data.useSoonDays} />
      {/if}
    </div>
    <div class="srow-level">
      <LevelControl value={item.level} label="Level of {item.name}" onchange={(level) => setLevel(item, level)} />
    </div>
    <!-- The name above is the control for keyboards and screen readers; this is the same door for the pointer. -->
    <button type="button" class="srow-edit" tabindex="-1" aria-hidden="true" onclick={() => edit(item)}>
      <Icon name="pencil" size={18} />
    </button>
  </li>
{/snippet}

<div class="page [--page-max:82rem]">
  <header class="mb-6 flex items-start justify-between gap-4 @min-[48rem]/main:items-end">
    <div class="min-w-0">
      <h1 class="t-title">Stock</h1>
      {#if summary}
        <p class="mt-2 max-w-[60ch] text-[0.9375rem] text-ink2 @min-[48rem]/main:text-base">
          <b class="font-bold text-ink">{summary.items} {summary.items === 1 ? "item" : "items"}</b>{#if summary.low}{` · ${summary.low} low`}{/if}{#if summary.gone}{` · ${summary.gone} gone`}{/if}{#if summary.soon}{` · ${summary.soon} to use soon`}{/if}
        </p>
      {/if}
    </div>
    <div class="flex shrink-0 items-center gap-2">
      <Button
        class="@max-[38.75rem]/main:w-11 @max-[38.75rem]/main:px-0"
        aria-label="Add an item by hand"
        onclick={() => edit(null)}
      >
        <Icon name="plus" size={18} />
        <span class="@max-[38.75rem]/main:hidden">Add an item</span>
      </Button>
    </div>
  </header>

  {#if drafts.voice}
    <div class="plate banner" role="status">
      <p><span class="font-bold">An update is waiting.</span> Nothing changes until you check it.</p>
      <div class="banner-actions">
        <a href="/update/{drafts.voice.id}" class="btn btn-secondary">Review the update</a>
      </div>
    </div>
  {/if}

  {#if missedMeal}
    {@const meal = missedMeal}
    <section class="plate banner" aria-labelledby="missed-meal">
      <p id="missed-meal">Did you cook <span class="font-bold">{meal.title}</span> {missedWhen}?</p>
      {#if confirmRemoveMeal}
        <div class="banner-actions" role="group" aria-label="Take {meal.title} off Planned?">
          <span class="t-meta">Take it off Planned?</span>
          <Button variant="danger" busy={mealBusy === "remove"} onclick={() => removeMissed(meal)}>Take it off</Button>
          <Button disabled={mealBusy !== null} onclick={() => (confirmRemoveMeal = false)}>Keep it</Button>
        </div>
      {:else}
        <div class="banner-actions">
          <a href="/cook/{meal.id}/cooked" class="btn btn-secondary">Yes, mark it cooked</a>
          <Button variant="quiet" busy={mealBusy === "move"} disabled={mealBusy !== null} onclick={() => moveMissed(meal)}>Cooking it tonight</Button>
          <Button variant="quiet" disabled={mealBusy !== null} onclick={() => (confirmRemoveMeal = true)}>Didn't make it</Button>
        </div>
      {/if}
      {#if mealError}<div class="banner-error"><ErrorNote message={mealError} /></div>{/if}
    </section>
  {/if}

  <VoiceBox bind:text />
  <ReceiptButton />

  <div class="stock-grid" class:has-side={hasSide}>
    <div class="min-w-0">
      {#if loadError}
        <div class="grid gap-3">
          <ErrorNote message={loadError} />
          <Button onclick={load}>Try again</Button>
        </div>
      {:else if !data}
        <Loading rows={4} height="h-18" label="Loading stock" />
      {:else if data.items.length === 0}
        <section class="plate p-5 text-center" data-empty>
          <h2 class="t-section">Nothing in stock yet</h2>
          <p class="t-meta mx-auto mt-1.5 max-w-[32ch]">
            Say what's in the kitchen and Cupboard sorts it into fridge, freezer and cupboard.
          </p>
          <div class="mx-auto mt-4 grid max-w-xs gap-2">
            <Button
              onclick={() => {
                text = "Two tins of chickpeas, half a bag of rice, a pack of chicken thighs use by Friday, a full box of eggs";
                document.getElementById("tell")?.focus();
              }}>Fill in an example</Button
            >
            <Button variant="quiet" onclick={() => edit(null)}>Add one by hand</Button>
          </div>
        </section>
      {:else}
        {#if data.items.length >= 12}
          <input
            type="search"
            class="field stock-search"
            placeholder="Find an item"
            aria-label="Find an item in stock"
            bind:value={query}
            autocomplete="off"
            autocapitalize="off"
            enterkeyhint="search"
          />
        {/if}

        <div class="tabs" role="group" aria-label="Show" use:roving>
          {#each filterOptions as option (option.value)}
            <button
              type="button"
              aria-pressed={filter === option.value}
              tabindex={filter === option.value ? 0 : -1}
              onclick={() => (filter = option.value)}
            >
              {option.label} <span class="n">{counts[option.value]}</span>
            </button>
          {/each}
        </div>

        <div class={rowError ? "mt-3" : ""}><ErrorNote message={rowError} /></div>

        {#each groups as group (group.location)}
          {@const open = openGone.includes(group.location)}
          <section class="stock-loc" aria-labelledby="loc-{group.location}">
            <h2 id="loc-{group.location}" class="t-section mb-2.5 flex items-baseline justify-between gap-3">
              {LOCATION_LABEL[group.location]}
              <span class="t-count">{group.count} {group.count === 1 ? "item" : "items"}</span>
            </h2>
            <ul class="plate rows m-0 list-none overflow-hidden p-0">
              {#each group.shown as item (item.id)}{@render row(item)}{/each}
              {#if group.gone.length > 0}
                <li>
                  <button type="button" class="gone-toggle" aria-expanded={open} onclick={() => toggleGone(group.location)}>
                    <span class="gone-chevron" class:open><Icon name="chevron" size={16} /></span>
                    {open ? "Hide gone" : "Gone"}
                    <span class="t-count">{group.gone.length}</span>
                  </button>
                </li>
                {#if open}{#each group.gone as item (item.id)}{@render row(item)}{/each}{/if}
              {/if}
            </ul>
          </section>
        {/each}

        {#if groups.length === 0}
          <p class="note-info mt-4">
            {query.trim() ? `Nothing called “${query.trim()}”.` : `Nothing in the ${filter === "all" ? "kitchen" : LOCATION_LABEL[filter as Location].toLowerCase()} yet.`}
          </p>
        {/if}
      {/if}
    </div>

    {#if hasSide && data}
      <aside class="stock-side" aria-label="Use soon, checks and the list">
        {#if useSoon.length > 0}
          <section class="plate panel" aria-labelledby="soon">
            <h2 id="soon" class="t-section mb-2 flex items-baseline justify-between gap-3">
              Use soon <span class="t-count">{useSoon.length}</span>
            </h2>
            <ul class="m-0 list-none p-0">
              {#each useSoon as item (item.id)}
                <li class="soon-row">
                  <button type="button" class="soon-name" onclick={() => edit(item)}>
                    <span class="sr-only">Edit </span><span class="cap inline-block">{item.name}</span>
                  </button>
                  <UseBy useBy={item.useBy!} dateKind={item.dateKind} today={data.today} soonDays={data.useSoonDays} />
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if notChecked.length > 0}
          <section class="plate panel" aria-labelledby="not-checked">
            <h2 id="not-checked" class="t-section flex items-baseline justify-between gap-3">
              Not checked lately <span class="t-count">{notChecked.length}</span>
            </h2>
            <p class="t-meta mt-1 mb-1.5">Tap what each is at now, even if it hasn't changed.</p>
            <ul class="m-0 list-none p-0">
              {#each checksShown as item (item.id)}
                <li class="check-row">
                  <div class="check-head">
                    <button type="button" class="soon-name" onclick={() => edit(item)}>
                      <span class="sr-only">Edit </span><span class="cap inline-block">{item.name}</span>
                    </button>
                    <span class="t-count">{agoLabel(daysSince(item.updatedAt, data.today))}</span>
                  </div>
                  <LevelControl value={item.level} label="{item.name} now" confirm onchange={(level) => check(item, level)} />
                </li>
              {/each}
            </ul>
            {#if notChecked.length > checksShown.length}
              <Button variant="quiet" class="mt-1 -ml-3" onclick={() => (showAllChecks = true)}>
                Show {notChecked.length - checksShown.length} more
              </Button>
            {/if}
          </section>
        {/if}

        {#if listLines}
          <section class="plate panel stock-list" aria-labelledby="on-list">
            <h2 id="on-list" class="t-section mb-3">On the list</h2>
            <p class="t-figure">
              {listLines.count}
              <span class="t-section text-ink2">{listLines.count === 1 ? "line" : "lines"}</span>
            </p>
            <p class="t-meta">{listMeta}</p>
            <a href="/list" class="btn btn-secondary btn-block mt-3.5">Open the list</a>
          </section>
        {/if}
      </aside>
    {/if}
  </div>
</div>

<ItemSheet open={sheetOpen} item={editing} onclose={() => (sheetOpen = false)} onsaved={saved} />
