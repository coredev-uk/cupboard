<script lang="ts">
  import type { DateKind } from "@shared/api";
  import { DATE_KIND_LABEL, useByInfo } from "../lib/format";

  let {
    useBy,
    dateKind,
    today,
    soonDays,
  }: { useBy: string; dateKind: DateKind; today: string; soonDays: number } = $props();

  const info = $derived(useByInfo(useBy, today, soonDays, dateKind));
  const label = $derived(DATE_KIND_LABEL[dateKind]);
</script>

<!-- A tear-off stub: the date kind on the tab, then how soon (or the date, when it is not soon). -->
<span class="sticker" data-state={info.state} role="img" aria-label="{label} {info.date}, {info.relative}">
  <span aria-hidden="true">{label}</span>
  <span aria-hidden="true">{info.state === "later" ? info.date : info.relative}</span>
</span>
