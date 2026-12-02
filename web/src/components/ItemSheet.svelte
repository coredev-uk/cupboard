<script lang="ts">
  import { defaultDateKind, type Category, type DateKind, type Item, type Level, type Location } from "@shared/api";
  import { api, errorMessage } from "../lib/api";
  import Button from "./Button.svelte";
  import ErrorNote from "./ErrorNote.svelte";
  import ItemFields from "./ItemFields.svelte";
  import Sheet from "./Sheet.svelte";
  import { showNotice } from "../lib/store.svelte";

  let {
    open,
    item,
    onclose,
    onsaved,
  }: { open: boolean; item: Item | null; onclose: () => void; onsaved: () => void } = $props();

  let name = $state("");
  let category = $state<Category>("other");
  let location = $state<Location>("cupboard");
  let level = $state<Level>("plenty");
  let useBy = $state<string | null>(null);
  let dateKind = $state<DateKind>("best-before");
  let brand = $state<string | null>(null);

  let busy = $state(false);
  let error = $state("");
  let confirmDelete = $state(false);

  // Reset the form whenever the sheet opens on something.
  $effect(() => {
    if (!open) return;
    name = item?.name ?? "";
    category = item?.category ?? "other";
    location = item?.location ?? "cupboard";
    level = item?.level ?? "plenty";
    useBy = item?.useBy ?? null;
    dateKind = item?.dateKind ?? defaultDateKind(category);
    brand = item?.brand ?? null;
    error = "";
    confirmDelete = false;
    busy = false;
    // Adding: start in the name field. Editing: leave focus on the dialog so the keyboard stays down.
    if (!item) setTimeout(() => document.querySelector<HTMLInputElement>("dialog[open] [data-name-field]")?.focus(), 60);
  });

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      error = "Give it a name first.";
      return;
    }
    busy = true;
    error = "";
    try {
      if (item) {
        await api.patchItem(item.id, {
          name: trimmed,
          category,
          location,
          level,
          useBy: location === "fridge" ? useBy : null,
          dateKind,
          brand,
        });
      } else {
        await api.createItem({ name: trimmed, category, location, level, useBy: location === "fridge" ? useBy : null, dateKind, brand });
        showNotice(`Added ${trimmed}.`);
      }
      onsaved();
    } catch (err) {
      error = errorMessage(err);
      busy = false;
    }
  }

  async function remove() {
    if (!item) return;
    busy = true;
    error = "";
    try {
      await api.deleteItem(item.id);
      showNotice(`Deleted ${item.name}.`);
      onsaved();
    } catch (err) {
      error = errorMessage(err);
      busy = false;
    }
  }
</script>

<Sheet {open} title={item ? "Edit item" : "Add an item"} {onclose}>
  <form
    class="grid gap-4"
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    <ItemFields bind:name bind:category bind:location bind:level bind:useBy bind:dateKind bind:brand disabled={busy} idPrefix="edit" />
    <ErrorNote message={error} />
    <Button type="submit" variant="primary" block {busy}>{item ? "Save" : "Add to stock"}</Button>

    {#if item}
      <div class="border-t border-rule-soft pt-4">
        {#if confirmDelete}
          <div class="grid gap-3 rounded-md border border-dashed border-edge bg-inset p-3.5">
            <p class="text-[0.9375rem] font-bold">Delete {item.name} from stock?</p>
            <div class="grid grid-cols-2 gap-2">
              <Button disabled={busy} onclick={() => (confirmDelete = false)}>Keep it</Button>
              <Button variant="danger" {busy} onclick={remove}>Delete</Button>
            </div>
          </div>
        {:else}
          <Button variant="danger" block disabled={busy} onclick={() => (confirmDelete = true)}>Delete item</Button>
        {/if}
      </div>
    {/if}
  </form>
</Sheet>
