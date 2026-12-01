<script lang="ts">
  import { CATEGORIES, LOCATIONS, type Category, type Level, type Location } from "@shared/api";
  import { categoryLabel, LOCATION_LABEL } from "../lib/format";
  import Choice from "./Choice.svelte";
  import LevelControl from "./Level.svelte";

  let {
    name = $bindable(),
    category = $bindable(),
    location = $bindable(),
    level = $bindable(),
    useBy = $bindable(),
    disabled = false,
    idPrefix,
  }: {
    name: string;
    category: Category;
    location: Location;
    level: Level;
    useBy: string | null;
    disabled?: boolean;
    idPrefix: string;
  } = $props();

  const locationOptions = LOCATIONS.map((value) => ({ value, label: LOCATION_LABEL[value] }));
</script>

<div class="grid gap-3.5">
  <div>
    <label class="field-label" for="{idPrefix}-name">Name</label>
    <input id="{idPrefix}-name" class="field" bind:value={name} {disabled} autocomplete="off" autocapitalize="sentences" maxlength="80" data-name-field />
  </div>

  <div>
    <span class="field-label" id="{idPrefix}-level-label">How much is left</span>
    <LevelControl value={level} label="How much is left" {disabled} onchange={(next) => (level = next)} />
  </div>

  <div>
    <span class="field-label">Where it lives</span>
    <Choice
      value={location}
      label="Where it lives"
      options={locationOptions}
      {disabled}
      onchange={(next) => {
        location = next;
        if (next !== "fridge") useBy = null;
      }}
    />
  </div>

  <div>
    <label class="field-label" for="{idPrefix}-category">Category</label>
    <select id="{idPrefix}-category" class="field" bind:value={category} {disabled}>
      {#each CATEGORIES as option (option)}
        <option value={option}>{categoryLabel(option)}</option>
      {/each}
    </select>
  </div>

  {#if location === "fridge"}
    <div>
      <label class="field-label" for="{idPrefix}-useby">Use by (leave empty if it has no date)</label>
      <div class="flex gap-2">
        <input
          id="{idPrefix}-useby"
          type="date"
          class="field min-w-0 flex-1"
          value={useBy ?? ""}
          {disabled}
          onchange={(event) => (useBy = event.currentTarget.value || null)}
        />
        {#if useBy}
          <button type="button" class="btn btn-secondary" {disabled} onclick={() => (useBy = null)}>Clear</button>
        {/if}
      </div>
    </div>
  {/if}
</div>
