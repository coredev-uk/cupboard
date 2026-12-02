<script lang="ts">
  import { LEVELS, type Level } from "@shared/api";
  import { LEVEL_LABEL } from "../lib/format";
  import { roving } from "../lib/roving";

  let {
    value,
    label,
    disabled = false,
    confirm = false,
    onchange,
  }: {
    value: Level;
    label: string;
    disabled?: boolean;
    /** Pressing the current level reports it too: "still right as it is". */
    confirm?: boolean;
    onchange: (level: Level) => void;
  } = $props();
</script>

<div class="seg" role="group" aria-label={label} use:roving>
  {#each LEVELS as level (level)}
    <button
      type="button"
      data-level={level}
      aria-pressed={value === level}
      tabindex={value === level ? 0 : -1}
      {disabled}
      onclick={() => (confirm || value !== level) && onchange(level)}
    >
      {LEVEL_LABEL[level]}
    </button>
  {/each}
</div>
