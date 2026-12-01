<script lang="ts">
  import type { Snippet } from "svelte";

  let { title, lead, actions }: { title: string; lead?: string; actions?: Snippet } = $props();
</script>

<header class="mb-5 flex items-start justify-between gap-3">
  <div class="min-w-0">
    <h1 class="t-title">{title}</h1>
    {#if lead}<p class="t-meta mt-1.5 max-w-[34ch]">{lead}</p>{/if}
  </div>
  {#if actions}<div class="flex shrink-0 items-center gap-2">{@render actions()}</div>{/if}
</header>
