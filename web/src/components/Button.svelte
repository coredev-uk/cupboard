<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  type Props = HTMLButtonAttributes & {
    variant?: "primary" | "secondary" | "quiet" | "danger";
    busy?: boolean;
    block?: boolean;
    children: Snippet;
  };

  let {
    variant = "secondary",
    busy = false,
    block = false,
    disabled,
    children,
    class: cls = "",
    onclick,
    ...rest
  }: Props = $props();

  // A busy button stays focusable (aria-disabled), so a keyboard user keeps their place; it just ignores presses.
  function press(event: MouseEvent & { currentTarget: EventTarget & HTMLButtonElement }) {
    if (busy) {
      event.preventDefault();
      return;
    }
    onclick?.(event);
  }
</script>

<button
  type="button"
  {...rest}
  class="btn btn-{variant} {block ? 'btn-block' : ''} {cls}"
  {disabled}
  aria-busy={busy}
  aria-disabled={busy ? true : undefined}
  onclick={press}
>
  {#if busy}<span class="spinner" aria-hidden="true"></span>{/if}
  {@render children()}
</button>
