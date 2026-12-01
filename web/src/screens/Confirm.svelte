<script lang="ts">
  import ConfirmBody from "./ConfirmBody.svelte";
  import { navigate } from "../lib/router.svelte";
  import { drafts } from "../lib/store.svelte";

  let { id }: { id: number } = $props();

  // Drafts live only in memory: a reload lands back on Stock.
  const draft = $derived(drafts.voice?.id === id ? drafts.voice : null);

  $effect(() => {
    if (!draft) navigate("/", { replace: true });
  });
</script>

{#if draft}
  {#key `${draft.id}:${draft.transcript.length}`}
    <ConfirmBody {draft} />
  {/key}
{/if}
