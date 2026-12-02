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

<div class="page [--page-max:72rem]">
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
      <section class="plate mb-5 border-dashed border-edge bg-inset p-4">
        <h2 class="t-section mb-1">Start here</h2>
        <p class="max-w-[64ch] text-[0.9375rem]">
          Nothing is set yet. Add the staples you always have, anything you won't eat, and a time limit for weeknight
          dinners if you want one. Suggestions and the shopping list use all of it.
        </p>
      </section>
    {/if}

    <div class="mb-4"><ErrorNote message={error} /></div>

    <div class="set-grid">
      <div class="set-col">
        <section class="plate" aria-labelledby="shop">
          <div class="set-head">
            <h2 id="shop" class="t-section">Shop</h2>
            <p class="t-meta mt-1">The shopping list is built for this shop.</p>
          </div>
          {#if settings.shops.length > 1}
            <div class="p-4">
              <Choice
                value={settings.shop}
                label="Shop"
                options={settings.shops.map((shop) => ({ value: shop.id, label: shop.name }))}
                disabled={saving === "shop"}
                onchange={(shop) => save("shop", () => api.patchSettings({ shop }))}
              />
            </div>
          {:else}
            <p class="px-4 py-3.5 text-[1.0625rem] font-bold">{settings.shops[0]?.name ?? settings.shop}</p>
          {/if}
        </section>

        <section class="plate" aria-labelledby="appearance">
          <div class="set-head">
            <h2 id="appearance" class="t-section">Appearance</h2>
            <p class="t-meta mt-1">System follows this device. The choice is kept on this device only.</p>
          </div>
          <div class="p-4">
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
          </div>
        </section>

        <section class="plate" aria-labelledby="time">
          <div class="set-head">
            <h2 id="time" class="t-section">Time to cook</h2>
            <p class="t-meta mt-1">A limit on how long a suggested dinner may take.</p>
          </div>
          <div class="rows">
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
      </div>

      <div class="set-col">
        {#each PREFERENCE_KINDS as kind (kind)}
          {@const entries = settings.preferences.filter((pref) => pref.kind === kind)}
          <section class="plate" aria-labelledby="pref-{kind}">
            <div class="set-head">
              <div class="min-w-0">
                <h2 id="pref-{kind}" class="t-section">{KINDS[kind].title}</h2>
                <p class="t-meta mt-1">{KINDS[kind].help}</p>
              </div>
              <span class="t-label shrink-0">{entries.length} saved</span>
            </div>
            <div class="p-4">
              {#if entries.length > 0}
                <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
                  {#each entries as pref (pref.id)}
                    <li class="chip max-w-full min-h-11 gap-1 py-1 pr-0 pl-3 text-[1rem]">
                      <span class="min-w-0 py-1">{pref.text}</span>
                      <button
                        type="button"
                        class="grid size-11 shrink-0 place-items-center rounded-md text-ink2 hover:text-ink disabled:opacity-40"
                        aria-label="Remove {pref.text}"
                        disabled={saving !== null}
                        onclick={() => remove(pref.id, pref.kind, pref.text)}
                      >
                        {#if saving === `rm:${pref.id}`}<span class="spinner"></span>{:else}<Icon name="close" size={18} />{/if}
                      </button>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="t-meta">Nothing saved yet.</p>
              {/if}
            </div>
            <form class="grid grid-cols-[1fr_auto] gap-2 border-t border-rule-soft p-4" onsubmit={(event) => add(kind, event)}>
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

        <section class="plate" aria-labelledby="about">
          <div class="set-head"><h2 id="about" class="t-section">About</h2></div>
          <dl class="rows m-0">
            <div class="flex items-baseline justify-between gap-4 px-4 py-3">
              <dt class="t-label">Model</dt>
              <dd class="m-0 min-w-0 break-all text-right text-[0.9375rem]">{settings.model}</dd>
            </div>
            <div class="flex items-baseline justify-between gap-4 px-4 py-3">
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
    </div>
  {/if}
</div>
