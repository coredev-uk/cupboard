<script lang="ts">
  import { PREFERENCE_KINDS, type PreferenceKind, type Settings } from "@shared/api";
  import Button from "../components/Button.svelte";
  import ErrorNote from "../components/ErrorNote.svelte";
  import Icon from "../components/Icon.svelte";
  import Choice from "../components/Choice.svelte";
  import Loading from "../components/Loading.svelte";
  import PageHeader from "../components/PageHeader.svelte";
  import TimeLimit from "../components/TimeLimit.svelte";
  import { api, errorMessage } from "../lib/api";
  import { showNotice } from "../lib/store.svelte";
  import { setTheme, theme, type ThemeChoice } from "../lib/theme.svelte";

  const KINDS: Record<PreferenceKind, { title: string; help: string; placeholder: string }> = {
    staple: {
      title: "Staples",
      help: "Always in the house. Never added to your list.",
      placeholder: "Salt, olive oil, black pepper…",
    },
    dislike: {
      title: "Dislikes",
      help: "Never suggested.",
      placeholder: "Something nobody eats",
    },
    note: {
      title: "Notes",
      help: "Anything else to keep in mind when suggesting meals.",
      placeholder: "Keep it low in salt",
    },
  };

  let settings = $state<Settings | null>(null);
  let loadError = $state("");
  let error = $state("");
  let saving = $state<string | null>(null);
  let drafts = $state<Record<PreferenceKind, string>>({ staple: "", dislike: "", note: "" });

  async function load() {
    loadError = "";
    try {
      settings = await api.settings();
    } catch (err) {
      loadError = errorMessage(err);
    }
  }
  load();

  async function save(key: string, task: () => Promise<Settings>) {
    saving = key;
    error = "";
    try {
      settings = await task();
      return true;
    } catch (err) {
      error = errorMessage(err);
      return false;
    } finally {
      saving = null;
    }
  }

  async function remove(id: number, kind: PreferenceKind, text: string) {
    if (!(await save(`rm:${id}`, () => api.deletePreference(id)))) return;
    showNotice(`Removed ${text}.`, null, {
      label: "Undo",
      run: async () => {
        await save(`add:${kind}`, () => api.addPreference(kind, text));
      },
    });
  }

  async function add(kind: PreferenceKind, event: SubmitEvent) {
    event.preventDefault();
    const text = drafts[kind].trim();
    if (!text) return;
    if (await save(`add:${kind}`, () => api.addPreference(kind, text))) {
      drafts[kind] = "";
      document.querySelector<HTMLInputElement>(`input[aria-label="Add to ${KINDS[kind].title.toLowerCase()}"]`)?.focus();
    }
  }

  const firstRun = $derived(
    settings !== null &&
      settings.preferences.length === 0 &&
      settings.weeknightMinutes === null &&
      settings.weekendMinutes === null,
  );
</script>

<div class="page [--page-max:60rem]">
  <PageHeader title="Settings" lead="What Cupboard should know about your household." />

  {#if loadError}
    <div class="grid gap-3">
      <ErrorNote message={loadError} />
      <Button onclick={load}>Try again</Button>
    </div>
  {:else if !settings}
    <Loading rows={3} height="h-28" label="Loading settings" />
  {:else}
    {#if firstRun}
      <section class="mb-5 rounded-xl border border-accent-ink bg-accent-tint p-3.5">
        <h2 class="t-section mb-1">Start here</h2>
        <p class="text-[0.9375rem]">
          Nothing is set yet. Add the staples you always have, anything you won't eat, and a time limit for weeknight
          dinners if you want one. Suggestions and the shopping list use all of it.
        </p>
      </section>
    {/if}

    <div class="mb-4"><ErrorNote message={error} /></div>

    <div class="settings-cols">
    <section aria-labelledby="shop">
      <h2 id="shop" class="t-section">Shop</h2>
      <p class="t-meta mb-2">The shopping list is built for this shop.</p>
      {#if settings.shops.length > 1}
        <Choice
          value={settings.shop}
          label="Shop"
          options={settings.shops.map((shop) => ({ value: shop.id, label: shop.name }))}
          disabled={saving === "shop"}
          onchange={(shop) => save("shop", () => api.patchSettings({ shop }))}
        />
      {:else}
        <p class="plate px-3.5 py-3 font-bold">{settings.shops[0]?.name ?? settings.shop}</p>
      {/if}
    </section>

    <section aria-labelledby="appearance">
      <h2 id="appearance" class="t-section">Appearance</h2>
      <p class="t-meta mb-2">System follows this device. The choice is kept on this device only.</p>
      <Choice
        value={theme.choice}
        label="Appearance"
        options={[
          { value: "system" as ThemeChoice, label: "System" },
          { value: "light" as ThemeChoice, label: "Light" },
          { value: "dark" as ThemeChoice, label: "Dark" },
        ]}
        onchange={setTheme}
      />
    </section>

    <section aria-labelledby="time">
      <h2 id="time" class="t-section mb-2">Time to cook</h2>
      <div class="plate rows overflow-hidden">
        <TimeLimit
          label="Weeknights"
          help="Monday to Friday dinners."
          value={settings.weeknightMinutes}
          fallback={30}
          busy={saving === "weeknight"}
          onchange={(minutes) => save("weeknight", () => api.patchSettings({ weeknightMinutes: minutes }))}
        />
        <TimeLimit
          label="Weekends"
          help="Saturday and Sunday."
          value={settings.weekendMinutes}
          fallback={60}
          busy={saving === "weekend"}
          onchange={(minutes) => save("weekend", () => api.patchSettings({ weekendMinutes: minutes }))}
        />
      </div>
    </section>

    {#each PREFERENCE_KINDS as kind (kind)}
      {@const entries = settings.preferences.filter((pref) => pref.kind === kind)}
      <section aria-labelledby="pref-{kind}">
        <h2 id="pref-{kind}" class="t-section">{KINDS[kind].title}</h2>
        <p class="t-meta mb-2">{KINDS[kind].help}</p>
        {#if entries.length > 0}
          <ul class="plate rows m-0 mb-2.5 list-none overflow-hidden p-0">
            {#each entries as pref (pref.id)}
              <li class="flex items-center justify-between gap-2 py-1 pr-1.5 pl-3.5">
                <span class="min-w-0 py-2 text-[1rem]">{pref.text}</span>
                <button
                  type="button"
                  class="icon-btn border-transparent!"
                  aria-label="Remove {pref.text}"
                  disabled={saving !== null}
                  onclick={() => remove(pref.id, pref.kind, pref.text)}
                >
                  {#if saving === `rm:${pref.id}`}<span class="spinner"></span>{:else}<Icon name="trash" size={20} />{/if}
                </button>
              </li>
            {/each}
          </ul>
        {/if}
        <form class="grid grid-cols-[1fr_auto] gap-2" onsubmit={(event) => add(kind, event)}>
          <input
            class="field"
            placeholder={KINDS[kind].placeholder}
            bind:value={drafts[kind]}
            readonly={saving !== null}
            maxlength="200"
            aria-label="Add to {KINDS[kind].title.toLowerCase()}"
            autocomplete="off"
          />
          <Button type="submit" busy={saving === `add:${kind}`} disabled={!drafts[kind].trim() || saving !== null}>Add</Button>
        </form>
      </section>
    {/each}

    <p class="note-info">
      You can also say these in the Tell Cupboard box on Stock, for example “I don't like olives”.
    </p>

    <section aria-labelledby="about">
      <h2 id="about" class="t-section mb-2">About</h2>
      <dl class="plate rows m-0 overflow-hidden">
        <div class="flex items-baseline justify-between gap-4 px-3.5 py-3">
          <dt class="t-label">Model</dt>
          <dd class="m-0 min-w-0 break-all text-right text-[0.9375rem]">{settings.model}</dd>
        </div>
        <div class="flex items-baseline justify-between gap-4 px-3.5 py-3">
          <dt class="t-label">Mealie</dt>
          <dd class="m-0 min-w-0 break-all text-right text-[0.9375rem]">
            {#if settings.mealieUrl}
              <a href={settings.mealieUrl} target="_blank" rel="noopener noreferrer">{settings.mealieUrl}</a>
            {:else}
              Not set
            {/if}
          </dd>
        </div>
      </dl>
    </section>
    </div>
  {/if}
</div>