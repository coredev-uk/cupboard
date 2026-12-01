<script lang="ts">
  import { api, errorMessage } from "../lib/api";
  import { navigate, router } from "../lib/router.svelte";
  import { drafts, showNotice } from "../lib/store.svelte";
  import Button from "./Button.svelte";
  import ErrorNote from "./ErrorNote.svelte";
  import Icon from "./Icon.svelte";

  let { text = $bindable("") }: { text: string } = $props();

  // The browser's own recogniser, where there is one. Dictation keyboards just type into the box.
  interface Recogniser {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onerror: ((event: { error: string }) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
  }
  type RecogniserCtor = new () => Recogniser;
  const ctor: RecogniserCtor | undefined =
    (window as unknown as { SpeechRecognition?: RecogniserCtor; webkitSpeechRecognition?: RecogniserCtor })
      .SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: RecogniserCtor }).webkitSpeechRecognition;

  let busy = $state(false);
  let error = $state("");
  let listening = $state(false);
  let recogniser: Recogniser | undefined;

  function toggleMic() {
    if (!ctor) return;
    if (listening) {
      recogniser?.stop();
      return;
    }
    error = "";
    const base = text.trim();
    const next = new ctor();
    next.lang = "en-GB";
    next.continuous = false;
    next.interimResults = true;
    next.onresult = (event) => {
      let heard = "";
      for (let i = 0; i < event.results.length; i++) heard += event.results[i]?.[0]?.transcript ?? "";
      text = base ? `${base} ${heard.trim()}` : heard.trim();
    };
    next.onerror = (event) => {
      error =
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "The microphone is off for this page. Use the keyboard's dictation instead."
          : event.error === "no-speech"
            ? "Nothing heard. Try again."
            : "Couldn't hear that. Try again, or type it.";
    };
    next.onend = () => (listening = false);
    recogniser = next;
    listening = true;
    next.start();
  }

  async function send(event: SubmitEvent) {
    event.preventDefault();
    const said = text.trim();
    if (!said || busy) return;
    recogniser?.stop();
    busy = true;
    error = "";
    const startedOn = router.path;
    try {
      const draft = await api.voice(said);
      drafts.voice = draft;
      text = "";
      // If you moved on while it was thinking, don't yank you back: leave a way to the check.
      if (router.path === startedOn) navigate(`/update/${draft.id}`);
      else showNotice("Your update is ready to check.", { href: `/update/${draft.id}`, label: "Check it" });
    } catch (err) {
      error = errorMessage(err);
    } finally {
      busy = false;
    }
  }
</script>

<form class="plate p-3.5" onsubmit={send}>
  <label for="tell" class="t-section mb-1 block">Tell Cupboard</label>
  <p class="t-meta mb-2.5">Say what you bought, used up or ran out of.</p>
  <div class="relative">
    <textarea
      id="tell"
      class="field {ctor ? 'pr-14' : ''}"
      rows="3"
      placeholder="Two tins of chickpeas, half a bag of rice, chicken thighs use by Friday"
      bind:value={text}
      readonly={busy}
      maxlength="2000"
      autocapitalize="sentences"
      onkeydown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && e.currentTarget.form?.requestSubmit()}
    ></textarea>
    {#if ctor}
      <button
        type="button"
        class="icon-btn absolute right-1.5 top-1.5 {listening ? 'border-accent-ink! bg-accent-tint! text-accent-ink!' : ''}"
        aria-label={listening ? "Stop listening" : "Dictate"}
        aria-pressed={listening}
        disabled={busy}
        onclick={toggleMic}
      >
        <Icon name="mic" size={22} />
      </button>
    {/if}
  </div>
  <div class="mt-2.5 grid gap-2.5">
    {#if busy}
      <div role="status" class="grid gap-1.5">
        <p class="t-meta">Cupboard is sorting that into items. A few seconds.</p>
        <div class="shimmer h-1.5"></div>
      </div>
    {/if}
    <ErrorNote message={error} />
    <Button type="submit" variant="primary" block {busy} disabled={!text.trim()}>
      {busy ? "Reading that…" : "Check what I said"}
    </Button>
  </div>
</form>
