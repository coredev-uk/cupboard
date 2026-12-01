<script lang="ts">
  import { onMount } from "svelte";

  let { steps, label }: { steps: string[]; label: string } = $props();

  let index = $state(0);
  let seconds = $state(0);

  onMount(() => {
    const timer = setInterval(() => {
      seconds += 1;
      if (seconds % 3 === 0 && index < steps.length - 1) index += 1;
    }, 1000);
    return () => clearInterval(timer);
  });
</script>

<div class="plate p-4" role="status" aria-live="polite" aria-label={label}>
  <p class="text-[1.0625rem] font-bold">
    {#key index}<span class="status-in block">{steps[index]}…</span>{/key}
  </p>
  <p class="t-meta mt-1">
    {#if seconds >= 30}
      Taking longer than usual. Cupboard gives up after about a minute and a half.
    {:else}
      This takes 10 to 20 seconds. It is safe to look at another tab meanwhile.
    {/if}
  </p>
  <div class="shimmer mt-3.5 h-1.5"></div>
</div>
<div class="ideas mt-3" aria-hidden="true">
  {#each [0, 1, 2] as n (n)}
    <div class="plate p-4" style="opacity: {1 - n * 0.22}">
      <div class="shimmer h-5 w-3/5"></div>
      <div class="shimmer mt-3 h-3.5 w-full"></div>
      <div class="shimmer mt-2 h-3.5 w-4/5"></div>
      <div class="mt-4 flex gap-2"><div class="shimmer h-7 w-20"></div><div class="shimmer h-7 w-24"></div></div>
    </div>
  {/each}
</div>
