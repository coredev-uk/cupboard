<script lang="ts">
  import Icon from "./Icon.svelte";

  let { href, label }: { href: string; label: string } = $props();
</script>

<a {href} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-[0.9375rem] font-bold text-ink2 no-underline hover:bg-hover">
  <Icon name="back" size={18} />
  {label}
</a>
