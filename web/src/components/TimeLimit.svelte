<script lang="ts">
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

<!-- One printed line of the form: the label on the left, the limit on the right once there is room. -->
<div class="@container px-4 py-3.5">
  <div class="grid gap-x-6 gap-y-3 @min-[28rem]:grid-cols-[minmax(0,1fr)_16rem] @min-[28rem]:items-center">
    <div class="min-w-0">
      <p class="text-[1.0625rem] leading-snug font-bold">{label}</p>
      <p class="t-meta">{help}</p>
    </div>
    <div class="grid gap-2.5">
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
        <div class="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center rounded-full border border-rule-soft bg-inset p-[3px]">
          <button
            type="button"
            class="grid size-11 place-items-center rounded-full text-ink hover:bg-field disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="5 minutes less"
            disabled={busy || value <= MIN}
            onclick={() => onchange(Math.max(MIN, value - STEP))}><Icon name="minus" size={18} /></button
          >
          <span class="text-center font-mono text-[0.9375rem]" aria-live="polite">{value} minutes</span>
          <button
            type="button"
            class="grid size-11 place-items-center rounded-full text-ink hover:bg-field disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="5 minutes more"
            disabled={busy || value >= MAX}
            onclick={() => onchange(Math.min(MAX, value + STEP))}><Icon name="plus" size={18} /></button
          >
        </div>
      {/if}
    </div>
  </div>
</div>
