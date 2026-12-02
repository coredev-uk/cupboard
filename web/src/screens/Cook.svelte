<script lang="ts">
  import type { Idea, IdeaSource, Item, Meal, Settings } from "@shared/api";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import Icon from "../components/Icon.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import UseBy from "../components/UseBy.svelte";
  import Waiting from "../components/Waiting.svelte";
  import { api, errorMessage } from "../lib/api";
  import { dinnerLabel, planDays, useByInfo } from "../lib/format";
  import { navigate } from "../lib/router.svelte";
  import { cookState, pickIdea, showNotice, suggest } from "../lib/store.svelte";

  const SOURCE_LABEL: Record<IdeaSource, string> = {
    mealie: "From your Mealie library",
    web: "From the web",
    ai: "Written by Cupboard",
  };
  const HINTS = ["Something quick", "Vegetarian", "Uses what needs eating first"];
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
  // The day chosen on each idea's card; a card nobody touched plans for `planFor`.
  let planForKey = $state<Record<string, string>>({});
  // Stock gives the use-by dates shown beside what an idea uses; without it the list is plain.
  let stockById = $state<Map<number, Item>>(new Map());
  let stockToday = $state(phoneToday);
  let soonDays = $state(3);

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
  api.stock().then(
    (stock) => {
      stockById = new Map(stock.items.map((item) => [item.id, item]));
      stockToday = stock.today;
      soonDays = stock.useSoonDays;
    },
    () => {},
  );

  const needsSetup = $derived(
    settings !== null && settings.weeknightMinutes === null && !settings.preferences.some((p) => p.kind === "staple"),
  );

  async function pick(idea: Idea) {
    const day = planForKey[idea.key] ?? planFor;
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

  // Something cooked that wasn't planned: the check screen works out what it used.
  let dish = $state("");

  function made(event: SubmitEvent) {
    event.preventDefault();
    const said = dish.trim();
    if (said) navigate(`/cook/made/${encodeURIComponent(said)}`);
  }

  function weekday(day: string): string {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
  }

  const suggestions = $derived(cookState.suggestions);
</script>

<div class="page [--page-max:82rem]">
  <PageHeader title="Cook" lead="What can you make from what's in? Three ideas, using what needs eating first." />

  <form class="plate ask" onsubmit={ask}>
    <label for="hint" class="ask-label">Anything in mind?</label>
    <input
      id="hint"
      class="field"
      placeholder="Something quick, uses the chicken, no oven…"
      bind:value={cookState.hint}
      maxlength="300"
      disabled={cookState.pending}
      autocomplete="off"
      enterkeyhint="go"
    />
    <Button type="submit" variant="primary" class="ask-go" busy={cookState.pending}>
      {cookState.pending ? "Thinking it over…" : suggestions ? "Suggest again" : "Suggest three"}
    </Button>
    <div class="hint-chips">
      {#each HINTS as text (text)}
        <button type="button" class="hint-chip" disabled={cookState.pending} onclick={() => (cookState.hint = text)}>{text}</button>
      {/each}
    </div>
    {#if cookState.error}<div class="ask-error"><ErrorNote message={cookState.error} /></div>{/if}
  </form>

  {#if needsSetup}
    <p class="note-info mb-6">
      Ideas get better when Cupboard knows your staples and any time limit for weeknights.
      <a href="/settings" class="font-bold">Set them in Settings</a>.
    </p>
  {/if}

  {#if mealsError}
    <div class="mb-4 grid gap-2">
      <ErrorNote message={mealsError} />
      <div><Button onclick={loadMeals}>Try again</Button></div>
    </div>
  {/if}

  <div class="cook-grid">
    {#if meals && meals.length > 0}
      <aside id="planned" class="plate planned scroll-mt-4" aria-labelledby="planned-h">
        <h2 id="planned-h" class="cook-sec">
          <span class="t-section">Planned</span>
          <span class="t-count">{meals.length}</span>
        </h2>
        <ol class="planned-list">
          {#each meals as meal (meal.id)}
            <li>
              <span class="day" class:today={meal.plannedFor === today}>
                <i>{weekday(meal.plannedFor)}</i>
                <b>{Number(meal.plannedFor.slice(8, 10))}</b>
              </span>
              <div class="pm">
                <h3 class="pm-title">{meal.title}</h3>
                <p class="t-meta">
                  {dinnerLabel(meal.plannedFor, today)}{meal.uses.length > 0 ? ` · Uses ${meal.uses.map((use) => use.name).join(", ")}` : ""}
                </p>
                {#if meal.mightNeed.length > 0}<p class="t-meta">You might need {meal.mightNeed.join(", ")}</p>{/if}
                {#if justAdded === meal.id || meal.plannedFor < today}
                  <div class="mt-1.5 flex flex-wrap gap-1.5">
                    {#if justAdded === meal.id}<span class="tag tag-info">Just added</span>{/if}
                    {#if meal.plannedFor < today}<span class="tag tag-warn">Not cooked yet</span>{/if}
                  </div>
                {/if}
                <label class="pm-move">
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
                <div class="pm-actions">
                  <Button variant="secondary" aria-label="Mark {meal.title} as cooked" onclick={() => navigate(`/cook/${meal.id}/cooked`)}>
                    <Icon name="check" size={20} /> Mark as cooked
                  </Button>
                  {#if confirmRemove !== meal.id}
                    {#if meal.mealieUrl}
                      <a href={meal.mealieUrl} target="_blank" rel="noopener noreferrer" class="btn btn-quiet">
                        Open in Mealie <Icon name="external" size={18} />
                      </a>
                    {/if}
                    <Button variant="quiet" aria-label="Remove {meal.title} from Planned" onclick={() => (confirmRemove = meal.id)}>Remove</Button>
                  {/if}
                </div>
                {#if confirmRemove === meal.id}
                  <div class="pm-confirm">
                    <span class="t-meta">Remove from Planned?</span>
                    <Button variant="danger" busy={removing} aria-label="Remove {meal.title}" onclick={() => removeMeal(meal.id)}>Remove</Button>
                    <Button disabled={removing} onclick={() => (confirmRemove = null)}>Keep</Button>
                  </div>
                {/if}
              </div>
            </li>
          {/each}
        </ol>
      </aside>
    {/if}
    <form class="plate ask made" onsubmit={made} aria-labelledby="made-label">
      <label id="made-label" for="made" class="ask-label">Cooked something that wasn't planned?</label>
      <p class="t-meta ask-help">Say what you made, and Cupboard works out what it used from stock for you to check.</p>
      <input
        id="made"
        class="field"
        placeholder="Chicken stir fry with half the peppers"
        bind:value={dish}
        maxlength="300"
        autocomplete="off"
        enterkeyhint="go"
      />
      <Button type="submit" disabled={!dish.trim()}>Check what it used</Button>
    </form>
    <section class="cook-ideas" aria-labelledby="ideas-h">
      <h2 id="ideas-h" class="cook-sec">
        <span class="t-section">Three ideas</span>
        {#if suggestions && !cookState.pending}<span class="t-label">Choose one to plan it</span>{/if}
      </h2>
      {#if cookState.pending}
        <Waiting steps={WAIT_STEPS} label="Finding meal ideas" />
      {:else if suggestions}
        <p class="t-meta mb-1">
          {suggestions.dayType === "weeknight" ? "Weeknight" : "Weekend"}:
          {suggestions.maxMinutes ? `up to ${suggestions.maxMinutes} minutes` : "no time limit"}{suggestions.hint ? ` · “${suggestions.hint}”` : ""}
        </p>
        <ErrorNote message={cookState.pickError} />
        <ul class="ideas">
          {#each suggestions.ideas as idea (idea.key)}
            {@const picked = (meals ?? []).some((meal) => meal.id === cookState.picked[idea.key])}
            {@const picking = cookState.picking === idea.key}
            <li class="plate idea">
              <div class="idea-hd">
                <p class="t-caps text-ink2">{SOURCE_LABEL[idea.source]}</p>
                <h3 class="idea-title">{idea.title}</h3>
                <p class="idea-time">{idea.minutes} min{idea.servings ? ` · Serves ${idea.servings}` : ""}</p>
                {#if idea.summary}<p class="idea-summary">{idea.summary}</p>{/if}
              </div>

              {#if idea.uses.length > 0}
                <ul class="uses" aria-label="Uses from stock">
                  {#each idea.uses as use (use.itemId)}
                    {@const item = stockById.get(use.itemId)}
                    <li>
                      <span class="cap inline-block">{use.name}</span>
                      {#if item && item.useBy && useByInfo(item.useBy, stockToday, soonDays, item.dateKind).state !== "later"}
                        <UseBy useBy={item.useBy} dateKind={item.dateKind} today={stockToday} {soonDays} />
                      {/if}
                    </li>
                  {/each}
                </ul>
              {/if}

              <div class="idea-need">
                {#if idea.mightNeed.length > 0}
                  <p class="text-[0.9375rem]"><span class="font-bold">You might need:</span> {idea.mightNeed.join(", ")}</p>
                {/if}
                {#if idea.toBuy.length > 0}
                  <p class="t-meta mt-1">Joins your list: {idea.toBuy.map((buy) => buy.name).join(", ")}</p>
                {/if}
              </div>

              <div class="idea-foot">
                <select
                  class="field"
                  aria-label="Plan {idea.title} for"
                  value={planForKey[idea.key] ?? planFor}
                  onchange={(e) => (planForKey[idea.key] = e.currentTarget.value)}
                  disabled={cookState.picking !== null}
                >
                  {#each planDays(today) as day (day.value)}
                    <option value={day.value}>{day.label}</option>
                  {/each}
                </select>
                <Button
                  variant="secondary"
                  busy={picking}
                  disabled={picked || (cookState.picking !== null && !picking)}
                  aria-label="{picked ? "In Planned" : "Plan"} {idea.title}"
                  onclick={() => pick(idea)}
                >
                  {picked ? "In Planned" : picking ? (idea.source === "mealie" ? "Opening…" : "Saving to Mealie…") : "Plan it"}
                </Button>
                {#if idea.url}
                  <a href={idea.url} target="_blank" rel="noopener noreferrer" class="btn btn-quiet idea-link">
                    See recipe <Icon name="external" size={18} />
                  </a>
                {/if}
              </div>
              {#if picking}<p class="t-meta idea-status" role="status">Saving a recipe to Mealie can take a few seconds.</p>{/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="t-meta">Ideas appear here, three at a time.</p>
      {/if}
    </section>
  </div>
</div>
