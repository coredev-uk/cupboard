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
        <!-- The stepper is cut like the coupon strip above it: three cells, perforated. -->
        <div class="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] overflow-hidden rounded-[5px] border-[1.5px] border-edge bg-field">
          <button
            type="button"
            class="grid h-11 place-items-center text-ink hover:bg-inset disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="5 minutes less"
            disabled={busy || value <= MIN}
            onclick={() => onchange(Math.max(MIN, value - STEP))}><Icon name="minus" size={18} /></button
          >
          <span class="grid place-items-center border-x-[1.5px] border-dashed border-rule text-[1rem] font-bold" aria-live="polite">{value} minutes</span>
          <button
            type="button"
            class="grid h-11 place-items-center text-ink hover:bg-inset disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="5 minutes more"
            disabled={busy || value >= MAX}
            onclick={() => onchange(Math.min(MAX, value + STEP))}><Icon name="plus" size={18} /></button
          >
        </div>
      {/if}
    </div>
  </div>
</div>
