<script lang="ts">
  import type { ListLine, Product, ShoppingList } from "@shared/api";
  import { api, errorMessage } from "../lib/api";
  import { showNotice } from "../lib/store.svelte";
  import { parsePence, pounds } from "../lib/format";
  import Button from "./Button.svelte";
  import ErrorNote from "./ErrorNote.svelte";
  import Icon from "./Icon.svelte";
  import LevelTag from "./LevelTag.svelte";

  let {
    line,
    shop,
    ticked,
    ontick,
    onlist,
  }: {
    line: ListLine;
    shop: string;
    ticked: boolean;
    ontick: (on: boolean) => void;
    onlist: (list: ShoppingList) => void;
  } = $props();

  let busy = $state<"qty" | "match" | "choose" | "pin" | "drop" | null>(null);
  let error = $state("");
  let editing = $state(false);
  let url = $state("");
  let price = $state("");

  async function run(kind: NonNullable<typeof busy>, task: () => Promise<ShoppingList>) {
    busy = kind;
    error = "";
    try {
      onlist(await task());
      return true;
    } catch (err) {
      error = errorMessage(err);
      return false;
    } finally {
      busy = null;
    }
  }

  const setQuantity = (quantity: number) => run("qty", () => api.setQuantity(line.key, quantity));
  const find = () => run("match", () => api.matchList([line.key]));

  async function drop() {
    const { key, name, source } = line;
    if (!(await run("drop", () => api.dropLine(key)))) return;
    showNotice(
      source === "stock" ? `Took ${name} off the list. It comes back if its level changes.` : `Took ${name} off the list.`,
      null,
      {
        label: "Undo",
        run: async () => {
          try {
            onlist(await api.restoreLine(key));
          } catch (err) {
            showNotice(errorMessage(err));
          }
        },
      },
    );
  }

  async function choose(alt: Product) {
    if (await run("choose", () => api.chooseProduct(line.key, alt.url))) editing = false;
  }

  async function pin(event: SubmitEvent) {
    event.preventDefault();
    const pasted = url.trim();
    if (!pasted) return;
    let parsed: number | null = null;
    if (price.trim()) {
      parsed = parsePence(price);
      if (parsed === null) {
        error = "That price doesn't look right. Try something like 2.50.";
        return;
      }
    }
    const ok = await run("pin", () => api.pinProduct(line.key, { url: pasted, ...(parsed !== null ? { price: parsed } : {}) }));
    if (ok) {
      editing = false;
      url = "";
      price = "";
    }
  }

  const lineTotal = $derived(line.product?.price != null ? line.product.price * line.quantity : null);
</script>

<li class="line px-3.5 py-3">
  <div class="line-grid">
    <label class="l-check grid size-11 place-items-center">
      <input type="checkbox" class="check" checked={ticked} onchange={(e) => ontick(e.currentTarget.checked)} aria-label="Bought {line.name}" />
    </label>

    <div class="l-info min-w-0">
      <p class="text-[1.0625rem] leading-snug font-bold {ticked ? 'text-ink2 line-through' : ''}">
        {line.name}{#if line.brand}<span class="t-meta font-normal"> · {line.brand}</span>{/if}
      </p>
      <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        {#if line.source === "stock" && line.level}
          <LevelTag level={line.level} />
        {:else}
          <span class="t-meta">For {line.mealTitle ?? "a planned meal"}</span>
        {/if}
      </p>
    </div>

    <p class="l-price pt-px text-[1.0625rem] font-bold">
      {#if lineTotal !== null}{pounds(lineTotal)}{:else if line.match === "pending"}<span class="shimmer inline-block h-4 w-12 align-middle"></span>{:else}<span class="t-meta font-normal">No price</span>{/if}
    </p>

    <div class="l-product min-w-0 text-[0.9375rem]">
      {#if line.match === "pending"}
        <div class="flex items-center gap-2" role="status">
          <div class="shimmer h-5 min-w-0 flex-1"></div>
          <span class="t-meta shrink-0">Looking on {shop}…</span>
        </div>
      {:else if line.match === "found" && line.product}
        <a href={line.product.url} target="_blank" rel="noopener noreferrer" class="-my-3 inline-flex items-start gap-1.5 py-3 leading-snug">
          <span>{line.product.title}</span>
          <span class="mt-0.5 shrink-0"><Icon name="external" size={16} /></span>
        </a>
        {#if line.product.price == null || line.quantity > 1 || line.product.origin === "manual"}
          <p class="t-meta mt-0.5">
            {#if line.product.price != null}
              {pounds(line.product.price)}{line.quantity > 1 ? ` × ${line.quantity}` : ""}
            {:else}
              No price found
            {/if}
            {#if line.product.origin === "manual"} · your link{/if}
          </p>
        {/if}
      {:else if line.match === "not-found"}
        <p class="t-meta">No match found on {shop}.</p>
        {#if !editing}
          <a href={line.searchUrl} target="_blank" rel="noopener noreferrer" class="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-bold">
            <Icon name="search" size={18} /> Search {shop}
          </a>
        {/if}
      {:else}
        <p class="t-meta">Not looked up yet.</p>
      {/if}
    </div>

    <div class="l-ctrl flex flex-wrap items-center gap-2">
      <div class="flex items-center" role="group" aria-label="Quantity of {line.name}">
        <button type="button" class="icon-btn" aria-label="One fewer {line.name}" aria-disabled={busy !== null || line.quantity <= 1} onclick={() => busy === null && line.quantity > 1 && setQuantity(line.quantity - 1)}>
          <Icon name="minus" size={18} />
        </button>
        <span class="w-9 text-center text-[1.0625rem] font-bold" aria-live="polite">{line.quantity}</span>
        <button type="button" class="icon-btn" aria-label="One more {line.name}" aria-disabled={busy !== null} onclick={() => busy === null && setQuantity(line.quantity + 1)}>
          <Icon name="plus" size={18} />
        </button>
      </div>
      {#if line.match === "none"}
        <Button busy={busy === "match"} disabled={busy !== null && busy !== "match"} aria-label="Find {shop} product for {line.name}" onclick={find}>Find</Button>
      {/if}
      {#if line.match !== "pending"}
        <Button variant="quiet" aria-expanded={editing} aria-label="{line.match === "found" ? "Change" : "Add a link for"} {line.name}" onclick={() => (editing = !editing)}>
          {line.match === "found" ? "Change" : "Add a link"}
        </Button>
      {/if}
      <button type="button" class="icon-btn ml-auto" aria-label="Take {line.name} off the list" aria-disabled={busy !== null} onclick={() => busy === null && drop()}>
        <Icon name="close" size={18} />
      </button>
    </div>

    {#if editing && line.match !== "pending"}
      <div class="l-panel grid gap-3 rounded-xl border border-rule bg-inset p-3">
        {#if line.alternatives.length > 0}
          <div>
            <p class="t-label mb-1.5">Other products</p>
            <ul class="m-0 grid list-none gap-1.5 p-0">
              {#each line.alternatives as alt (alt.url)}
                <li class="flex items-center gap-2 rounded-lg bg-plate p-2 pl-3">
                  <div class="min-w-0 flex-1 text-[0.9375rem] leading-snug">
                    <a href={alt.url} target="_blank" rel="noopener noreferrer">{alt.title}</a>
                    <p class="t-meta">{alt.price != null ? pounds(alt.price) : "No price"}</p>
                  </div>
                  <Button busy={busy === "choose"} disabled={busy !== null && busy !== "choose"} aria-label="Use {alt.title}" onclick={() => choose(alt)}>Use this</Button>
                </li>
              {/each}
            </ul>
          </div>
        {/if}

        <form class="grid gap-2" onsubmit={pin}>
          <p class="t-label">Paste your own {shop} link</p>
          <input
            class="field"
            type="url"
            inputmode="url"
            placeholder="https://…"
            bind:value={url}
            disabled={busy !== null}
            autocomplete="off"
            autocapitalize="off"
            aria-label="{shop} product link"
          />
          <div class="grid grid-cols-[1fr_auto] gap-2">
            <input
              class="field"
              inputmode="decimal"
              placeholder="Price, if known"
              bind:value={price}
              disabled={busy !== null}
              aria-label="Price in pounds"
            />
            <Button type="submit" variant="primary" busy={busy === "pin"} disabled={!url.trim() || busy !== null}>Save link</Button>
          </div>
        </form>

        <div class="flex flex-wrap items-center gap-2">
          <a href={line.searchUrl} target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
            <Icon name="search" size={18} /> Search {shop}
          </a>
        </div>
      </div>
    {/if}

    <div class="l-err"><ErrorNote message={error} /></div>
  </div>
</li>
