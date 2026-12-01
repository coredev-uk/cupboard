<script lang="ts" generics="T extends string">
  import { roving } from "../lib/roving";

  let {
    value,
    options,
    label,
    disabled = false,
    onchange,
  }: {
    value: T;
    options: { value: T; label: string }[];
    label: string;
    disabled?: boolean;
    onchange: (value: T) => void;
  } = $props();
</script>

<div class="seg" role="group" aria-label={label} use:roving>
  {#each options as option (option.value)}
    <button
      type="button"
      aria-pressed={value === option.value}
      tabindex={value === option.value ? 0 : -1}
      {disabled}
      onclick={() => value !== option.value && onchange(option.value)}
    >
      {option.label}
    </button>
  {/each}
</div>
