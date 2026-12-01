<script lang="ts">
  import { onMount } from "svelte";

  let { rows = 3, height = "h-20", label }: { rows?: number; height?: string; label: string } = $props();

  let slow = $state(false);

  onMount(() => {
    const timer = setTimeout(() => (slow = true), 8000);
    return () => clearTimeout(timer);
  });
</script>

<div class="grid gap-2" aria-busy="true">
  <p class="t-meta" role="status">{slow ? `Still ${label.toLowerCase()}. It may be slow or unreachable.` : `${label}…`}</p>
  {#each Array.from({ length: rows }, (_, n) => n) as n (n)}<div class="shimmer {height} rounded-xl"></div>{/each}
</div>
