<script lang="ts">
  import { router } from "../lib/router.svelte";
  import Icon, { type IconName } from "./Icon.svelte";

  const tabs: { href: string; label: string; icon: IconName; current: (route: string) => boolean }[] = [
    { href: "/", label: "Stock", icon: "stock", current: (r) => r === "stock" || r === "confirm" },
    { href: "/cook", label: "Cook", icon: "cook", current: (r) => r === "cook" || r === "cooked" },
    { href: "/list", label: "List", icon: "list", current: (r) => r === "list" },
    { href: "/settings", label: "Settings", icon: "settings", current: (r) => r === "settings" },
  ];
</script>

<!-- A bottom tab bar on phones; a left rail from 700px up. -->
<nav aria-label="Main" class="nav">
  <a href="/" class="nav-brand" aria-label="Cupboard, Stock">
    <svg width="32" height="32" viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#151920" />
      <rect x="124" y="108" width="264" height="296" rx="30" fill="none" stroke="#c9a24f" stroke-width="26" />
      <path d="M256 108v296" stroke="#c9a24f" stroke-width="20" />
      <circle cx="224" cy="258" r="13" fill="#ece5d3" />
      <circle cx="288" cy="258" r="13" fill="#ece5d3" />
    </svg>
    <span class="nav-brand-name"><b>Cupboard</b><span>Kitchen stock book</span></span>
  </a>
  <ul class="nav-list">
    {#each tabs as tab (tab.href)}
      {@const here = tab.current(router.route.name)}
      <li>
        <a href={tab.href} class="nav-item" aria-current={here ? "page" : undefined}>
          <Icon name={tab.icon} />
          {tab.label}
        </a>
      </li>
    {/each}
  </ul>
</nav>
