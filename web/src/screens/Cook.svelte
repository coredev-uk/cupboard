<script lang="ts">
  import type { Idea, IdeaSource, Meal, Settings } from "@shared/api";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import Icon from "../components/Icon.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import Waiting from "../components/Waiting.svelte";
  import { api, errorMessage } from "../lib/api";
  import { dinnerLabel, planDays } from "../lib/format";
  import { navigate } from "../lib/router.svelte";
  import { cookState, pickIdea, showNotice, suggest } from "../lib/store.svelte";

  const SOURCE_LABEL: Record<IdeaSource, string> = { mealie: "In Mealie", web: "From the web", ai: "Written for you" };
  const WAIT_STEPS = [
    "Looking at what's in stock",
    "Checking what is close to its use-by date",
    "Reading your Mealie recipes",
    "Finding ideas that fit",
    "Writing up three options",
  ];

  let meals = $state<Meal[] | null>(null);
  let mealsError = $state("");
  let settings = $state<Settings | null>(null);
  let justAdded = $state<number | null>(null);
  let confirmRemove = $state<number | null>(null);
  let removing = $state(false);
  let moving = $state<number | null>(null);
  // The server's day (the household's time zone) replaces the phone's once meals have loaded.
  const phoneToday = new Date().toLocaleDateString("en-CA");
  let today = $state(phoneToday);
  let planFor = $state(phoneToday);

  async function loadMeals() {
    mealsError = "";
    try {
      const response = await api.meals();
      meals = response.meals;
      if (planFor < response.today) planFor = response.today;
      today = response.today;
    } catch (err) {
      mealsError = errorMessage(err);
    }
  }
  loadMeals();
  api.settings().then(
    (value) => (settings = value),
    () => {},
  );

  const needsSetup = $derived(
    settings !== null && settings.weeknightMinutes === null && !settings.preferences.some((p) => p.kind === "staple"),
  );

  async function pick(idea: Idea) {
    const day = planFor;
    const meal = await pickIdea(idea.key, day);
    if (!meal) return;
    justAdded = meal.id;
    await loadMeals();
    const when = dinnerLabel(day, today);
    const planned = `Saved to Mealie and planned for ${when === "Tonight" || when === "Tomorrow" ? when.toLowerCase() : when}.`;
    showNotice(
      idea.toBuy.length > 0 ? `${planned} What's missing is on your list.` : planned,
      idea.toBuy.length > 0 ? { href: "/list", label: "List" } : null,
    );
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("planned")?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }

  async function removeMeal(id: number) {
    removing = true;
    mealsError = "";
    try {
      await api.deleteMeal(id);
      confirmRemove = null;
      await loadMeals();
    } catch (err) {
      mealsError = errorMessage(err);
    } finally {
      removing = false;
    }
  }

  async function moveMeal(meal: Meal, plannedFor: string) {
    moving = meal.id;
    mealsError = "";
    try {
      const moved = await api.moveMeal(meal.id, plannedFor);
      meals = (meals ?? []).map((m) => (m.id === moved.id ? moved : m)).sort((a, b) => a.plannedFor.localeCompare(b.plannedFor));
    } catch (err) {
      mealsError = errorMessage(err);
    } finally {
      moving = null;
    }
  }

  function ask(event: SubmitEvent) {
    event.preventDefault();
    suggest();
  }

  const suggestions = $derived(cookState.suggestions);
  // One primary button on screen: the first idea, else the first planned meal, else asking.
  const lead = $derived<"idea" | "planned" | "ask">(suggestions ? "idea" : meals && meals.length > 0 ? "planned" : "ask");
</script>

<div class="page [--page-max:80rem]">
  <PageHeader title="Cook" lead="Ideas from what's in the kitchen, and the meals you've chosen." />

  <div class="cook-top">
  {#if meals && meals.length > 0}
    <section id="planned" class="cook-planned scroll-mt-4" aria-labelledby="planned-h">
      <h2 id="planned-h" class="t-section mb-2 flex items-baseline gap-2">Planned <span class="t-label">{meals.length}</span></h2>
      <ul class="grid-auto m-0 list-none p-0">
        {#each meals as meal, index (meal.id)}
          <li class="plate p-3.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="tag tag-plain">{SOURCE_LABEL[meal.source]}</span>
              {#if justAdded === meal.id}<span class="tag tag-info">Just added</span>{/if}
              {#if meal.plannedFor < today}<span class="tag tag-warn">Not cooked yet</span>{/if}
            </div>
            <h3 class="mt-1.5 text-[1.125rem] leading-tight font-bold">{meal.title}</h3>
            <label class="mt-2.5 flex items-center gap-2.5">
              <span class="t-label shrink-0">Dinner for</span>
              <select
                class="field min-w-0 flex-1"
                value={meal.plannedFor}
                disabled={moving !== null}
                onchange={(e) => moveMeal(meal, e.currentTarget.value)}
              >
                {#each planDays(today, meal.plannedFor) as day (day.value)}
                  <option value={day.value}>{day.label}</option>
                {/each}
              </select>
            </label>
            {#if meal.uses.length > 0}
              <p class="t-meta mt-1.5">Uses {meal.uses.map((use) => use.name).join(", ")}</p>
            {/if}
            {#if meal.mightNeed.length > 0}
              <p class="t-meta mt-1">You might need {meal.mightNeed.join(", ")}</p>
            {/if}
            <div class="mt-3 grid gap-2">
              <Button variant={lead === "planned" && index === 0 ? "primary" : "secondary"} block aria-label="Mark {meal.title} as cooked" onclick={() => navigate(`/cook/${meal.id}/cooked`)}>
                <Icon name="check" size={20} /> Mark as cooked
              </Button>
              {#if confirmRemove === meal.id}
                <div class="flex flex-wrap items-center gap-2">
                  <span class="t-meta">Remove from Planned?</span>
                  <Button variant="danger" busy={removing} aria-label="Remove {meal.title}" onclick={() => removeMeal(meal.id)}>Remove</Button>
                  <Button disabled={removing} onclick={() => (confirmRemove = null)}>Keep</Button>
                </div>
              {:else}
                <div class="flex flex-wrap gap-2">
                  {#if meal.mealieUrl}
                    <a href={meal.mealieUrl} target="_blank" rel="noopener noreferrer" class="btn btn-secondary flex-1">
                      Open in Mealie <Icon name="external" size={18} />
                    </a>
                  {/if}
                  <Button variant="quiet" aria-label="Remove {meal.title} from Planned" onclick={() => (confirmRemove = meal.id)}>Remove</Button>
                </div>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  <div class="cook-ask">
  <h2 class="t-section mb-2">Ask for ideas</h2>
  <form class="plate p-3.5" onsubmit={ask}>
    <label for="hint" class="field-label">A hint, if you like</label>
    <div class="ask-row grid gap-2.5">
      <input
        id="hint"
        class="field"
        placeholder="Something with the chicken, or quick"
        bind:value={cookState.hint}
        maxlength="300"
        disabled={cookState.pending}
        autocomplete="off"
        enterkeyhint="go"
      />
      <Button type="submit" variant={lead === "ask" ? "primary" : "secondary"} busy={cookState.pending}>
        {cookState.pending ? "Thinking it over…" : suggestions ? "Ask again" : "What can I make?"}
      </Button>
    </div>
    <div class="mt-2.5"><ErrorNote message={cookState.error} /></div>
  </form>

  {#if needsSetup}
    <p class="note-info mt-3">
      Ideas get better when Cupboard knows your staples and any time limit for weeknights.
      <a href="/settings" class="font-bold">Set them in Settings</a>.
    </p>
  {/if}

  </div>
  </div>
  {#if mealsError}
    <div class="mb-4 grid gap-2">
      <ErrorNote message={mealsError} />
      <div><Button onclick={loadMeals}>Try again</Button></div>
    </div>
  {/if}

  <div class="mt-5">
    {#if cookState.pending}
      <Waiting steps={WAIT_STEPS} label="Finding meal ideas" />
    {:else if suggestions}
      <h2 class="t-section mb-0.5">Three ideas</h2>
      <p class="t-meta mb-3">
        {suggestions.dayType === "weeknight" ? "Weeknight" : "Weekend"}:
        {suggestions.maxMinutes ? `up to ${suggestions.maxMinutes} minutes` : "no time limit"}{suggestions.hint ? ` · “${suggestions.hint}”` : ""}
      </p>
      <label class="mb-3 flex max-w-sm items-center gap-2.5">
        <span class="t-label shrink-0">Plan for</span>
        <select class="field min-w-0 flex-1" bind:value={planFor} disabled={cookState.picking !== null}>
          {#each planDays(today) as day (day.value)}
            <option value={day.value}>{day.label}</option>
          {/each}
        </select>
      </label>
      <ErrorNote message={cookState.pickError} />
      <ul class="ideas m-0 mt-3 list-none p-0">
        {#each suggestions.ideas as idea, index (idea.key)}
          {@const picked = (meals ?? []).some((meal) => meal.id === cookState.picked[idea.key])}
          {@const picking = cookState.picking === idea.key}
          <li class="plate idea p-4">
            <div class="idea-body h-full">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="tag tag-plain">{SOURCE_LABEL[idea.source]}</span>
                  <span class="tag tag-plain">{idea.minutes} min</span>
                  {#if idea.servings}<span class="tag tag-plain">Serves {idea.servings}</span>{/if}
                </div>
                <h3 class="mt-2 text-[1.1875rem] leading-tight font-bold">{idea.title}</h3>
                <p class="mt-1.5 text-[0.9375rem]">{idea.summary}</p>
              </div>

              <div class="flex flex-col">
                {#if idea.uses.length > 0}
                  <p class="t-label mb-1.5">Uses from stock</p>
                  <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0">
                    {#each idea.uses as use (use.itemId)}<li class="chip">{use.name}</li>{/each}
                  </ul>
                {/if}

                {#if idea.mightNeed.length > 0}
                  <p class="mt-3 rounded-lg bg-inset px-3 py-2 text-[0.9375rem]">
                    <span class="font-bold">You might need</span> {idea.mightNeed.join(", ")}
                  </p>
                {/if}
                {#if idea.toBuy.length > 0}
                  <p class="t-meta mt-2">Joins your list: {idea.toBuy.map((buy) => buy.name).join(", ")}</p>
                {/if}

                <div class="mt-auto flex flex-wrap items-center gap-2 pt-3.5">
                  <Button
                    variant={index === 0 ? "primary" : "secondary"}
                    class="min-w-40 flex-1"
                    busy={picking}
                    disabled={picked || (cookState.picking !== null && !picking)}
                    aria-label="{picked ? "In Planned" : "Choose"} {idea.title}"
                    onclick={() => pick(idea)}
                  >
                    {picked ? "In Planned" : picking ? (idea.source === "mealie" ? "Opening…" : "Saving to Mealie…") : "Choose this"}
                  </Button>
                  {#if idea.url}
                    <a href={idea.url} target="_blank" rel="noopener noreferrer" class="btn btn-quiet">
                      See recipe <Icon name="external" size={18} />
                    </a>
                  {/if}
                </div>
                {#if picking}<p class="t-meta mt-2" role="status">Saving a recipe to Mealie can take a few seconds.</p>{/if}
              </div>
            </div>
          </li>
        {/each}
      </ul>
    {:else if meals && meals.length === 0}
      <p class="t-meta text-center">Ideas appear here, three at a time.</p>
    {/if}
  </div>
</div>
