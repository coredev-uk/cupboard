<script lang="ts">
  import Button from "./Button.svelte";
  import Choice from "./Choice.svelte";
  import Icon from "./Icon.svelte";

  let {
    label,
    help,
    value,
    fallback,
    busy,
    onchange,
  }: {
    label: string;
    help: string;
    value: number | null;
    /** The limit to start from when switching from "no limit". */
    fallback: number;
    busy: boolean;
    onchange: (minutes: number | null) => void;
  } = $props();

  const STEP = 5;
  const MIN = 10;
  const MAX = 240;
</script>

<div class="px-3.5 py-3">
  <p class="text-[1.0625rem] font-bold">{label}</p>
  <p class="t-meta mb-2.5">{help}</p>
  <Choice
    value={value === null ? "none" : "limit"}
    label={label}
    disabled={busy}
    options={[
      { value: "none", label: "No limit" },
      { value: "limit", label: "Up to" },
    ]}
    onchange={(next) => onchange(next === "none" ? null : fallback)}
  />
  {#if value !== null}
    <div class="mt-2.5 flex items-center gap-1">
      <button
        type="button"
        class="icon-btn"
        aria-label="5 minutes less"
        disabled={busy || value <= MIN}
        onclick={() => onchange(Math.max(MIN, value - STEP))}><Icon name="minus" size={18} /></button
      >
      <span class="min-w-24 text-center text-[1.125rem] font-bold" aria-live="polite">{value} minutes</span>
      <button
        type="button"
        class="icon-btn"
        aria-label="5 minutes more"
        disabled={busy || value >= MAX}
        onclick={() => onchange(Math.min(MAX, value + STEP))}><Icon name="plus" size={18} /></button
      >
    </div>
  {/if}
</div>
