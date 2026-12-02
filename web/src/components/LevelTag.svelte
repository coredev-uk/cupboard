<script lang="ts">
  import type { Level } from "@shared/api";
  import { LEVEL_LABEL } from "../lib/format";

  let { level }: { level: Level } = $props();
  // Plenty is quiet; amber and red only report low and gone.
  const tone = { plenty: "tag-plain", low: "tag-warn", gone: "tag-bad" } as const;
</script>

<span class="tag {tone[level]}">{LEVEL_LABEL[level]}</span>
