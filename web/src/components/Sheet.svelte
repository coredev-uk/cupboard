<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";

  let { open, title, onclose, children }: { open: boolean; title: string; onclose: () => void; children: Snippet } = $props();

  let dialog: HTMLDialogElement | undefined = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<!-- svelte-ignore a11y_autofocus -->
<dialog
  autofocus
  bind:this={dialog}
  class="sheet"
  aria-label={title}
  onclose={onclose}
  onclick={(event) => event.target === dialog && onclose()}
>
  {#if open}
    <div class="p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <div class="mb-4 flex items-center justify-between gap-3">
        <h2 class="t-section">{title}</h2>
        <button type="button" class="icon-btn" aria-label="Close" onclick={onclose}><Icon name="close" size={20} /></button>
      </div>
      {@render children()}
    </div>
  {/if}
</dialog>
