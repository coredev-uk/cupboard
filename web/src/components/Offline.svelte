<script lang="ts">
  import { onMount } from "svelte";

  let online = $state(navigator.onLine);

  onMount(() => {
    const up = () => (online = true);
    const down = () => (online = false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  });
</script>

{#if !online}
  <p class="offline" role="status">You're offline. Cupboard can't save changes until you're back.</p>
{/if}
