<script lang="ts">
  import {
    CATEGORIES,
    DATE_KINDS,
    defaultDateKind,
    LOCATIONS,
    type Category,
    type DateKind,
    type Level,
    type Location,
  } from "@shared/api";
  import { categoryLabel, DATE_KIND_LABEL, LOCATION_LABEL } from "../lib/format";
  import Choice from "./Choice.svelte";
  import LevelControl from "./Level.svelte";

  let {
    name = $bindable(),
    category = $bindable(),
    location = $bindable(),
    level = $bindable(),
    useBy = $bindable(),
    dateKind = $bindable(),
    brand = $bindable(),
    disabled = false,
    idPrefix,
  }: {
    name: string;
    category: Category;
    location: Location;
    level: Level;
    useBy: string | null;
    dateKind: DateKind;
    brand: string | null;
    disabled?: boolean;
    idPrefix: string;
  } = $props();

  const locationOptions = LOCATIONS.map((value) => ({ value, label: LOCATION_LABEL[value] }));
  const kindOptions = DATE_KINDS.map((value) => ({ value, label: DATE_KIND_LABEL[value] }));
  // Changing the category picks its usual date kind, until the kind is chosen by hand.
  let kindChosen = $state(false);
</script>

<!-- One column in the sheet; two once there is room (the edit panel on Confirm). -->
<div class="@container">
  <div class="grid gap-x-4 gap-y-4 @min-[34rem]:grid-cols-2">
    <div>
      <label class="field-label" for="{idPrefix}-name">Name</label>
      <input id="{idPrefix}-name" class="field" bind:value={name} {disabled} autocomplete="off" autocapitalize="sentences" maxlength="80" data-name-field />
    </div>

    <div>
      <label class="field-label" for="{idPrefix}-brand">Brand (only if it has to be this one)</label>
      <input
        id="{idPrefix}-brand"
        class="field"
        value={brand ?? ""}
        {disabled}
        autocomplete="off"
        autocapitalize="words"
        maxlength="60"
        placeholder="Any"
        oninput={(event) => (brand = event.currentTarget.value.trim() || null)}
      />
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
      <select
        id="{idPrefix}-category"
        class="field"
        bind:value={category}
        {disabled}
        onchange={() => {
          if (!kindChosen) dateKind = defaultDateKind(category);
        }}
      >
        {#each CATEGORIES as option (option)}
          <option value={option}>{categoryLabel(option)}</option>
        {/each}
      </select>
    </div>

    {#if location === "fridge"}
      <div>
        <span class="field-label">What the date means</span>
        <Choice
          value={dateKind}
          label="What the date means"
          options={kindOptions}
          {disabled}
          onchange={(next) => {
            dateKind = next;
            kindChosen = true;
          }}
        />
      </div>
      <div class="@min-[34rem]:col-span-2">
        <label class="field-label" for="{idPrefix}-useby">{DATE_KIND_LABEL[dateKind]} (leave empty if it has no date)</label>
        <div class="flex gap-2 @min-[34rem]:max-w-80">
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
        <p class="t-meta mt-2 max-w-[60ch]">
          {dateKind === "use-by"
            ? "A safety date, for meat, fish, milk and leftovers. Past it, it's left out of meal ideas."
            : "A quality date. Past it, it's usually fine, so it's used first."}
        </p>
      </div>
    {/if}
  </div>
</div>
