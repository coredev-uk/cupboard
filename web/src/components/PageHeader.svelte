<script lang="ts">
  import type { Snippet } from "svelte";

  let { title, lead, actions }: { title: string; lead?: string; actions?: Snippet } = $props();
</script>

<header class="mb-6 flex items-start justify-between gap-4 @min-[48rem]/main:items-end">
  <div class="min-w-0">
    <h1 class="t-title">{title}</h1>
    {#if lead}<p class="mt-2 max-w-[60ch] text-[0.9375rem] text-ink2 @min-[48rem]/main:text-base">{lead}</p>{/if}
  </div>
  {#if actions}<div class="flex shrink-0 items-center gap-2">{@render actions()}</div>{/if}
</header>
