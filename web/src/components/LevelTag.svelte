<script lang="ts">
  import type { Level } from "@shared/api";
  import { LEVEL_LABEL } from "../lib/format";

  let { level }: { level: Level } = $props();
  const tone = { plenty: "tag-ok", low: "tag-warn", gone: "tag-bad" } as const;
</script>

<span class="tag {tone[level]}">{LEVEL_LABEL[level]}</span>
