<script lang="ts">
  import Icon from "./Icon.svelte";

  let { message }: { message: string } = $props();
</script>

<div role="alert" aria-live="assertive">
  {#if message}
    <p class="note-error status-in">
      <span class="mt-px shrink-0"><Icon name="alert" size={20} /></span>
      <span>{message}</span>
    </p>
  {/if}
</div>
