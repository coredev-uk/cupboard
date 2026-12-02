<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";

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

<!-- In the page's flow, not over it: the strip takes its own height, so no title or control is ever hidden behind it. -->
{#if !online}
  <p class="offline-strip" role="status">
    <Icon name="alert" size={18} />
    <span>You're offline. Cupboard can't save changes until you're back.</span>
  </p>
{/if}

<style>
  .offline-strip {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    margin: 0;
    padding: calc(env(safe-area-inset-top) + 0.5rem) calc(env(safe-area-inset-right) + 1rem) 0.5rem
      calc(env(safe-area-inset-left) + 1rem);
    background: var(--c-inset);
    border-bottom: 1px solid var(--c-rule);
    color: var(--c-ink);
    font-size: 0.9375rem;
    font-weight: 700;
    text-align: left;
  }

  .offline-strip :global(svg) {
    flex: none;
  }
</style>
