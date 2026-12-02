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
    prompt,
    onvisit,
    ondismiss,
    onconfirm,
  }: {
    line: ListLine;
    shop: string;
    ticked: boolean;
    ontick: (on: boolean) => void;
    onlist: (list: ShoppingList) => void;
    /** Back from the shop after opening this line's product: ask whether it went in the basket. */
    prompt: boolean;
    /** The product link was opened. */
    onvisit: () => void;
    ondismiss: () => void;
    onconfirm: () => void;
  } = $props();

  let busy = $state<"qty" | "match" | "choose" | "pin" | "drop" | null>(null);
  let error = $state("");
  let editing = $state(false);
  const panelId = $derived(`line-panel-${line.key.replace(/[^a-z0-9]/gi, "-")}`);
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
  const lacksProduct = $derived(line.match === "none" || line.match === "not-found");
</script>

<li class="line" class:line-needs={lacksProduct} class:line-here={prompt}>
  <div class="line-grid">
    <label class="l-check grid size-11 place-items-center">
      <input type="checkbox" class="check" checked={ticked} onchange={(e) => ontick(e.currentTarget.checked)} aria-label="Bought {line.name}" />
    </label>

    <div class="l-info min-w-0">
      <p class="line-name cap {ticked ? 'text-ink2 line-through' : ''}">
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

    <div class="l-product min-w-0">
      {#if line.match === "pending"}
        <div class="flex items-center gap-2" role="status">
          <div class="shimmer h-5 min-w-0 flex-1"></div>
          <span class="t-meta shrink-0">Looking on {shop}…</span>
        </div>
      {:else if line.match === "found" && line.product}
        <div class="flex min-w-0 items-center gap-2">
          <a
            href={line.product.url}
            target="_blank"
            rel="noopener noreferrer"
            class="line-link"
            onclick={onvisit}
            onauxclick={onvisit}
          >
            <span class="truncate">{line.product.title}</span>
            <span class="shrink-0"><Icon name="external" size={16} /></span>
          </a>
          {#if line.product.origin === "manual"}<span class="t-meta shrink-0">your link</span>{/if}
        </div>
      {:else if line.match === "not-found"}
        <p class="t-meta">
          No match on {shop}.
          <a href={line.searchUrl} target="_blank" rel="noopener noreferrer" class="line-link">
            Search {shop} <span class="shrink-0"><Icon name="external" size={16} /></span>
          </a>
        </p>
      {:else}
        <p class="t-meta">No product yet</p>
      {/if}
    </div>

    <p class="l-qty">{line.quantity > 1 ? `× ${line.quantity}` : "1"}</p>

    <div class="l-price">
      {#if lacksProduct}
        <Button busy={busy === "match"} disabled={busy !== null && busy !== "match"} aria-label="Find {shop} product for {line.name}" onclick={find}>Find</Button>
      {:else if line.match === "pending"}
        <span class="shimmer inline-block h-4 w-12 align-middle"></span>
      {:else}
        {#if lineTotal !== null}
          <b>{pounds(lineTotal)}</b>
          {#if line.quantity > 1 && line.product?.price != null}<span class="t-meta block">{line.quantity} × {pounds(line.product.price)}</span>{/if}
        {:else}
          <span class="t-meta">No price</span>
          {#if line.quantity > 1}<span class="t-meta l-qty-narrow">× {line.quantity}</span>{/if}
        {/if}
      {/if}
    </div>

    <button
      type="button"
      class="icon-btn l-edit"
      aria-label="Edit {line.name}"
      aria-expanded={editing}
      aria-controls={editing ? panelId : undefined}
      onclick={() => (editing = !editing)}
    >
      <Icon name="pencil" size={18} />
    </button>

    {#if prompt}
      <div class="l-ask" role="group" aria-label="Back from {shop}">
        <p><b>Back from {shop}.</b> Did {line.quantity} × {line.product?.title ?? line.name} go in the basket?</p>
        <Button variant="quiet" onclick={ondismiss}>Not yet</Button>
        <Button variant="primary" onclick={onconfirm}>Yes, tick it</Button>
      </div>
    {/if}

    {#if editing}
      <div class="l-panel" id={panelId}>
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center" role="group" aria-label="Quantity of {line.name}">
            <button type="button" class="icon-btn" aria-label="One fewer {line.name}" aria-disabled={busy !== null || line.quantity <= 1} onclick={() => busy === null && line.quantity > 1 && setQuantity(line.quantity - 1)}>
              <Icon name="minus" size={18} />
            </button>
            <span class="w-10 text-center text-[1.0625rem] font-bold" aria-live="polite">{line.quantity}</span>
            <button type="button" class="icon-btn" aria-label="One more {line.name}" aria-disabled={busy !== null} onclick={() => busy === null && setQuantity(line.quantity + 1)}>
              <Icon name="plus" size={18} />
            </button>
          </div>
          {#if line.match !== "pending"}
            <a href={line.searchUrl} target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
              <Icon name="search" size={18} /> Search {shop}
            </a>
          {/if}
          <Button variant="danger" class="ml-auto" busy={busy === "drop"} disabled={busy !== null && busy !== "drop"} aria-label="Take {line.name} off the list" onclick={drop}>
            Take off the list
          </Button>
        </div>

        {#if line.match !== "pending"}
          {#if line.alternatives.length > 0}
            <div>
              <p class="t-label mb-1.5">Other products</p>
              <ul class="m-0 grid list-none gap-1.5 p-0">
                {#each line.alternatives as alt (alt.url)}
                  <li class="flex items-center gap-2 rounded-xl border border-rule-soft bg-plate p-2 pl-3">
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

          <form class="pin-form" onsubmit={pin}>
            <p class="t-label pin-label">Paste your own {shop} link</p>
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
            <input
              class="field"
              inputmode="decimal"
              placeholder="Price, if known"
              bind:value={price}
              disabled={busy !== null}
              aria-label="Price in pounds"
            />
            <Button type="submit" busy={busy === "pin"} disabled={!url.trim() || busy !== null}>Save link</Button>
          </form>
        {/if}
      </div>
    {/if}

    <div class="l-err"><ErrorNote message={error} /></div>
  </div>
</li>
