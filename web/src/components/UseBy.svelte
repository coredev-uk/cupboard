<script lang="ts">
  import { useByInfo } from "../lib/format";

  let { useBy, today, soonDays }: { useBy: string; today: string; soonDays: number } = $props();

  const info = $derived(useByInfo(useBy, today, soonDays));
</script>

<span class="sticker" data-state={info.state} role="img" aria-label="Use by {info.date}, {info.relative}">
  <span aria-hidden="true">{info.state === "later" ? "Use by" : info.relative}</span>
  <span aria-hidden="true">{info.date}</span>
</span>
