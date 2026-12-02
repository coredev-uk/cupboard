<script lang="ts">
  import { clearNotice, notice } from "../lib/store.svelte";
  import Icon from "./Icon.svelte";
</script>

<div class="pointer-events-none fixed top-[calc(env(safe-area-inset-top)+0.5rem)] right-0 left-(--rail-w) z-40 px-4" aria-live="polite">
  {#if notice.message}
    {#key notice.id}
      <div
        class="status-in pointer-events-auto mx-auto flex max-w-160 items-center gap-3 rounded-2xl border border-rule-soft bg-plate px-4 py-3 text-ink shadow-[var(--shadow-sheet)]"
      >
        <span class="min-w-0 flex-1 text-[0.9375rem] font-semibold">{notice.message}</span>
        {#if notice.action}
          {@const action = notice.action}
          <button
            type="button"
            class="min-h-11 shrink-0 px-2 font-bold text-link underline"
            onclick={() => {
              // `action` is derived from the notice: read it before clearing makes it null.
              const { run } = action;
              clearNotice();
              void run();
            }}>{action.label}</button
          >
        {/if}
        {#if notice.link}
          <a href={notice.link.href} onclick={clearNotice} class="shrink-0 font-bold text-link underline">{notice.link.label}</a>
        {/if}
        <button type="button" class="-mr-2 grid size-11 shrink-0 place-items-center text-ink2" aria-label="Dismiss" onclick={clearNotice}>
          <Icon name="close" size={18} />
        </button>
      </div>
    {/key}
  {/if}
</div>
