<script lang="ts">
  import Loading from "../components/Loading.svelte";
  import ConfirmBody from "./ConfirmBody.svelte";
  import { api, ApiFailure, errorMessage } from "../lib/api";
  import { navigate } from "../lib/router.svelte";
  import { drafts, showNotice } from "../lib/store.svelte";

  let { id }: { id: number } = $props();

  const draft = $derived(drafts.voice?.id === id ? drafts.voice : null);

  // After a reload (or iOS relaunching the app) the draft is no longer in memory: the server
  // keeps it for a day, so fetch it. Gone means applied, discarded or expired: back to Stock.
  $effect(() => {
    if (draft) return;
    const wanted = id;
    api.draft(wanted).then(
      (fetched) => {
        if (wanted === id) drafts.voice = fetched;
      },
      (err) => {
        if (wanted !== id) return;
        showNotice(err instanceof ApiFailure && err.status === 404 ? "That update has gone: it was applied, discarded or is over a day old." : errorMessage(err));
        navigate("/", { replace: true });
      },
    );
  });
</script>

{#if draft}
  {#key `${draft.id}:${draft.transcript.length}`}
    <ConfirmBody {draft} />
  {/key}
{:else}
  <div class="page [--page-max:72rem]">
    <Loading rows={3} label="Loading the update" />
  </div>
{/if}
