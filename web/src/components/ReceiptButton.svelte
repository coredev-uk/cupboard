<script lang="ts">
  import { api, errorMessage } from "../lib/api";
  import { navigate, router } from "../lib/router.svelte";
  import { drafts, showNotice } from "../lib/store.svelte";
  import Button from "./Button.svelte";
  import ErrorNote from "./ErrorNote.svelte";
  import Icon from "./Icon.svelte";

  // A photo of a receipt (camera or library) becomes an update to check, like a spoken one.
  let busy = $state(false);
  let error = $state("");
  let input: HTMLInputElement;

  /**
   * Phone photos are several megabytes, and iPhones take HEIC, which the model can't read. Drawing
   * it to a canvas decodes whatever the browser can show and re-encodes it as a JPEG; 2000px on
   * the long side keeps a receipt's small print legible.
   */
  async function asJpeg(file: File): Promise<Blob> {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), "image/jpeg", 0.85),
    );
  }

  async function read() {
    const file = input.files?.[0];
    input.value = "";
    if (!file || busy) return;
    busy = true;
    error = "";
    const startedOn = router.path;
    try {
      let photo: Blob;
      try {
        photo = await asJpeg(file);
      } catch {
        throw new Error("Couldn't open that photo. Try taking it again.");
      }
      const draft = await api.receipt(photo);
      drafts.voice = draft;
      if (router.path === startedOn) navigate(`/update/${draft.id}`);
      else showNotice("Your receipt is ready to check.", { href: `/update/${draft.id}`, label: "Check it" });
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<div class="mt-3 grid gap-2">
  <input bind:this={input} type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" onchange={read} />
  <Button variant="secondary" block {busy} onclick={() => input.click()}>
    <Icon name="receipt" size={20} />
    {busy ? "Reading the receipt…" : "Add from a receipt"}
  </Button>
  {#if busy}
    <div role="status" class="grid gap-1.5">
      <p class="t-meta">Reading every line. It can take half a minute for a big shop.</p>
      <div class="shimmer h-1.5"></div>
    </div>
  {/if}
  <ErrorNote message={error} />
</div>
