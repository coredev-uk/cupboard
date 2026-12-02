<script lang="ts">
  import Notice from "./components/Notice.svelte";
  import Offline from "./components/Offline.svelte";
  import TabBar from "./components/TabBar.svelte";
  import { router } from "./lib/router.svelte";
  import { clearNotice, notice } from "./lib/store.svelte";
  import Confirm from "./screens/Confirm.svelte";
  import Cook from "./screens/Cook.svelte";
  import CookedCheck from "./screens/CookedCheck.svelte";
  import List from "./screens/List.svelte";
  import Settings from "./screens/Settings.svelte";
  import Stock from "./screens/Stock.svelte";

  const route = $derived(router.route);

  let main: HTMLElement | undefined = $state();
  let first = true;

  // After moving to another screen, put focus at the top of it so keyboards and screen readers follow.
  $effect(() => {
    router.path;
    if (first) {
      first = false;
      return;
    }
    main?.focus({ preventScroll: true });
  });

  function skip(event: MouseEvent) {
    event.preventDefault();
    main?.focus();
  }

  const TITLES = { stock: "Stock", confirm: "Check this", cook: "Cook", cooked: "Cooked", made: "Cooked", list: "List", settings: "Settings", missing: "Not found" } as const;

  $effect(() => {
    document.title = `${TITLES[route.name]} · Cupboard`;
  });

  // A notice raised just before a navigation survives it; one older than that goes when you move on.
  $effect(() => {
    router.path;
    if (Date.now() - notice.at > 1000) clearNotice();
  });
</script>

<a href="#main" class="skip" onclick={skip}>Skip to content</a>
<Offline />
<div class="shell">
<TabBar />
<main class="main" id="main" tabindex="-1" bind:this={main}>
  {#if route.name === "stock"}
    <Stock />
  {:else if route.name === "confirm"}
    <Confirm id={route.id} />
  {:else if route.name === "cook"}
    <Cook />
  {:else if route.name === "cooked"}
    {#key route.mealId}<CookedCheck target={{ mealId: route.mealId }} />{/key}
  {:else if route.name === "made"}
    {#key route.dish}<CookedCheck target={{ dish: route.dish }} />{/key}
  {:else if route.name === "list"}
    <List />
  {:else if route.name === "settings"}
    <Settings />
  {:else}
    <div class="page [--page-max:40rem]">
      <header class="mb-6">
        <h1 class="t-title">Not found</h1>
        <p class="mt-2 max-w-[60ch] text-[0.9375rem] text-ink2 @min-[48rem]/main:text-base">There is nothing at this address.</p>
      </header>
      <div class="plate p-4">
        <p class="t-meta mb-4">The link may be out of date. Your stock is where you left it.</p>
        <a href="/" class="btn btn-primary">Back to Stock</a>
      </div>
    </div>
  {/if}
</main>
</div>

<Notice />
