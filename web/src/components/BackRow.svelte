<script lang="ts">
  import Icon from "./Icon.svelte";

  let { href, label }: { href: string; label: string } = $props();
</script>

<a {href} class="-ml-3 mb-3 inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-[0.9375rem] font-semibold text-ink2 no-underline hover:bg-hover hover:text-ink">
  <Icon name="back" size={18} />
  {label}
</a>
