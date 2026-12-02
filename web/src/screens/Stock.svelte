<script lang="ts">
  import { LOCATIONS, type Item, type Level, type Location, type StockResponse } from "@shared/api";
  import Button from "../components/Button.svelte";
  import Choice from "../components/Choice.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import Icon from "../components/Icon.svelte";
  import ItemSheet from "../components/ItemSheet.svelte";
  import LevelControl from "../components/Level.svelte";
  import Loading from "../components/Loading.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import UseBy from "../components/UseBy.svelte";
  import ReceiptButton from "../components/ReceiptButton.svelte";
  import VoiceBox from "../components/VoiceBox.svelte";
  import { api, errorMessage } from "../lib/api";
  import { categoryLabel, LEVEL_LABEL, LOCATION_LABEL, useByInfo } from "../lib/format";
  import { drafts, showNotice } from "../lib/store.svelte";

  let data = $state<StockResponse | null>(null);
  let loadError = $state("");
  let rowError = $state("");
  let filter = $state<"all" | Location>("all");
  let text = $state("");
  let query = $state("");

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

  // Quick taps overlap; only the latest one may settle the row.
  const latest = new Map<number, number>();

  async function setLevel(item: Item, level: Level) {
    const previous = item.level;
    const ticket = (latest.get(item.id) ?? 0) + 1;
    latest.set(item.id, ticket);
    item.level = level;
    rowError = "";
    try {
      const saved = await api.patchItem(item.id, { level });
      if (latest.get(item.id) !== ticket) return;
      item.level = saved.level;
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

  function edit(item: Item | null) {
    editing = item;
    sheetOpen = true;
  }

  function saved() {
    sheetOpen = false;
    load();
  }

  const visible = $derived(
    data
      ? data.items.filter(
          (item) =>
            (filter === "all" || item.location === filter) && item.name.toLowerCase().includes(query.trim().toLowerCase()),
        )
      : [],
  );
  const useSoon = $derived(
    data
      ? visible.filter(
          (item) =>
            item.useBy && item.level !== "gone" && useByInfo(item.useBy, data!.today, data!.useSoonDays).state !== "later",
        )
      : [],
  );
  const groups = $derived(
    LOCATIONS.map((location) => ({
      location,
      items: visible.filter((item) => item.location === location && !useSoon.includes(item)),
    })).filter((group) => group.items.length > 0),
  );

  const summary = $derived.by(() => {
    if (!data || data.items.length === 0) return undefined;
    const low = data.items.filter((item) => item.level === "low").length;
    const gone = data.items.filter((item) => item.level === "gone").length;
    const parts = [`${data.items.length} items`];
    if (low) parts.push(`${low} low`);
    if (gone) parts.push(`${gone} gone`);
    return parts.join(" · ");
  });

  const filterOptions = [
    { value: "all" as const, label: "All" },
    ...LOCATIONS.map((value) => ({ value, label: LOCATION_LABEL[value] })),
  ];
</script>

{#snippet row(item: Item, showLocation: boolean)}
  <li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
    <button
      type="button"
      class="row-edit -m-1 min-h-11 min-w-28 flex-1 rounded-md bg-transparent p-1 text-left"
      onclick={() => edit(item)}
    >
      <span class="flex items-start gap-1 text-[1.0625rem] leading-snug font-bold {item.level === 'gone' ? 'text-ink2' : ''}">
        <span class="min-w-0"><span class="sr-only">Edit </span>{item.name}</span>
        <span class="mt-px shrink-0 text-muted"><Icon name="chevron" size={16} /></span>
      </span>
      <span class="t-meta block">
        {item.brand ? `${item.brand} · ` : ""}{showLocation ? `${LOCATION_LABEL[item.location]} · ` : ""}{categoryLabel(item.category)}
      </span>
</button>
    <LevelControl value={item.level} label="Level of {item.name}" onchange={(level) => setLevel(item, level)} />
    {#if item.useBy && data && item.level !== "gone"}
      <div class="basis-full">
        <UseBy useBy={item.useBy} dateKind={item.dateKind} today={data.today} soonDays={data.useSoonDays} />
      </div>
    {/if}
  </li>
{/snippet}

<div class="page [--page-max:80rem]">
  <PageHeader title="Stock" lead={summary}>
    {#snippet actions()}
      <button type="button" class="icon-btn" aria-label="Add an item by hand" onclick={() => edit(null)}>
        <Icon name="plus" />
      </button>
    {/snippet}
  </PageHeader>

  <div class="stock-split">
    <div class="stock-side">
      {#if drafts.voice}
        <div class="plate mb-3 flex items-center justify-between gap-3 p-3.5" role="status">
          <p class="text-[0.9375rem]"><span class="font-bold">An update is waiting.</span> Check it before it's lost.</p>
          <a href="/update/{drafts.voice.id}" class="btn btn-primary shrink-0">Review</a>
        </div>
      {/if}

      <VoiceBox bind:text />
      <ReceiptButton />

      {#if data && data.items.length >= 12}
        <input
          type="search"
          class="field mt-4"
          placeholder="Find an item"
          aria-label="Find an item in stock"
          bind:value={query}
          autocomplete="off"
          autocapitalize="off"
          enterkeyhint="search"
        />
      {/if}

      <div class="mt-4">
        <Choice value={filter} options={filterOptions} label="Show" onchange={(next) => (filter = next)} />
      </div>

      <div class="mt-3"><ErrorNote message={rowError} /></div>

      {#if data && useSoon.length > 0}
        <section class="mt-5" aria-labelledby="soon">
          <h2 id="soon" class="t-section mb-2 flex items-baseline gap-2">
            Use soon <span class="t-label">{useSoon.length}</span>
          </h2>
          <ul class="plate rows m-0 list-none overflow-hidden p-0">
            {#each useSoon as item (item.id)}{@render row(item, true)}{/each}
          </ul>
        </section>
      {/if}
    </div>

    <div class="stock-main">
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
          <div class="mt-4 grid gap-2">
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
        <div class="flow">
          <div class="flow-cols">
            {#each groups as group (group.location)}
              <section aria-labelledby="loc-{group.location}">
                <h2 id="loc-{group.location}" class="t-section mb-2 flex items-baseline gap-2">
                  {LOCATION_LABEL[group.location]} <span class="t-label">{group.items.length}</span>
                </h2>
                <ul class="plate rows m-0 list-none overflow-hidden p-0">
                  {#each group.items as item (item.id)}{@render row(item, false)}{/each}
                </ul>
              </section>
            {/each}
          </div>
        </div>

        {#if useSoon.length === 0 && groups.length === 0}
          <p class="note-info">
            {query.trim() ? `Nothing called “${query.trim()}”.` : `Nothing in the ${filter === "all" ? "kitchen" : LOCATION_LABEL[filter as Location].toLowerCase()} yet.`}
          </p>
        {/if}
      {/if}
    </div>
  </div>
</div>

<ItemSheet open={sheetOpen} item={editing} onclose={() => (sheetOpen = false)} onsaved={saved} />
