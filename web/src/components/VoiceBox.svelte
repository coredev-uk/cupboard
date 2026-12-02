<script lang="ts">
  import { onDestroy } from "svelte";
  import { api, errorMessage } from "../lib/api";
  import { navigate, router } from "../lib/router.svelte";
  import { drafts, showNotice } from "../lib/store.svelte";
  import Button from "./Button.svelte";
  import ErrorNote from "./ErrorNote.svelte";
  import Icon from "./Icon.svelte";

  let { text = $bindable("") }: { text: string } = $props();

  // Record here, transcribe on the server (OpenRouter), and the words land in the box to check.
  // Dictation keyboards still just type into the box.
  const canRecord = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  const MAX_SECONDS = 120;

  let busy = $state(false);
  let error = $state("");
  let mic = $state<"idle" | "starting" | "recording" | "transcribing">("idle");
  let seconds = $state(0);
  let recorder: MediaRecorder | undefined;
  let stream: MediaStream | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;

  const elapsed = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);

  /** Safari records MP4 (AAC); Chrome and Firefox record WebM or Ogg (Opus). */
  function recordingType(): string {
    const types = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
    return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  }

  function releaseMic() {
    clearInterval(timer);
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
  }

  async function startRecording() {
    error = "";
    mic = "starting";
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      mic = "idle";
      error =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Cupboard can't use the microphone. Allow it when asked, or type it instead."
          : "Couldn't start the microphone. Try again, or type it instead.";
      return;
    }
    const type = recordingType();
    const chunks: Blob[] = [];
    const next = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    next.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    next.onstop = () => {
      releaseMic();
      void transcribe(new Blob(chunks, { type: next.mimeType || type }));
    };
    recorder = next;
    seconds = 0;
    mic = "recording";
    next.start();
    timer = setInterval(() => {
      seconds += 1;
      if (seconds >= MAX_SECONDS) next.stop();
    }, 1000);
  }

  async function transcribe(recording: Blob) {
    mic = "transcribing";
    try {
      const heard = (await api.transcribe(recording)).text;
      if (!heard) {
        error = "Nothing heard. Try again a little closer.";
      } else {
        const base = text.trim();
        text = base ? `${base} ${heard}` : heard;
      }
    } catch (err) {
      error = errorMessage(err);
    } finally {
      mic = "idle";
    }
  }

  function toggleMic() {
    if (mic === "recording") recorder?.stop();
    else if (mic === "idle") void startRecording();
  }

  // Leaving the screen mid-recording drops it and turns the microphone off.
  onDestroy(() => {
    if (recorder?.state === "recording") {
      recorder.onstop = null;
      recorder.stop();
    }
    releaseMic();
  });

  async function send(event: SubmitEvent) {
    event.preventDefault();
    const said = text.trim();
    if (!said || busy || mic !== "idle") return;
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

  // One line until the words need more; then it grows to fit (up to the CSS max-height).
  let field: HTMLTextAreaElement | undefined = $state();

  function fit() {
    if (!field) return;
    field.style.height = "auto";
    const border = field.offsetHeight - field.clientHeight;
    field.style.height = `${field.scrollHeight + border}px`;
  }

  $effect(() => {
    void text;
    fit();
  });
</script>

<svelte:window onresize={fit} />

<form class="plate tell" onsubmit={send}>
  <div class="tell-grid {canRecord ? '' : 'tell-nomic'}">
    <label for="tell" class="tell-label">
      <span class="tell-name">Tell Cupboard</span>
      <span class="tell-sub">What you bought, used or ran out of</span>
    </label>
    <textarea
      id="tell"
      bind:this={field}
      class="field tell-field"
      rows="1"
      placeholder="Two tins of chickpeas, half a bag of rice, chicken thighs use by Friday"
      bind:value={text}
      readonly={busy || mic === "transcribing"}
      maxlength="2000"
      autocapitalize="sentences"
      onkeydown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && e.currentTarget.form?.requestSubmit()}
    ></textarea>
    {#if canRecord}
      <button
        type="button"
        class="icon-btn tell-mic {mic === 'recording' ? 'border-accent-ink! bg-accent-tint! text-accent-ink!' : ''}"
        aria-label={mic === "recording" ? "Stop recording" : "Record"}
        aria-pressed={mic === "recording"}
        disabled={busy || mic === "starting" || mic === "transcribing"}
        onclick={toggleMic}
      >
        <Icon name={mic === "recording" ? "stop" : "mic"} size={22} />
      </button>
    {/if}
    <Button type="submit" variant="primary" class="tell-go" {busy} disabled={!text.trim() || mic !== "idle"}>
      {busy ? "Reading that…" : "Check it"}
    </Button>
  </div>
  <div class="tell-status">
    {#if mic === "recording"}
      <p class="t-meta" role="status">
        Listening <span class="tabular-nums">{elapsed}</span>. Tap stop when you're done.
      </p>
    {:else if mic === "transcribing"}
      <div role="status" class="grid gap-1.5">
        <p class="t-meta">Writing that down…</p>
        <div class="shimmer h-1.5"></div>
      </div>
    {:else if busy}
      <div role="status" class="grid gap-1.5">
        <p class="t-meta">Cupboard is sorting that into items. A few seconds.</p>
        <div class="shimmer h-1.5"></div>
      </div>
    {/if}
    <ErrorNote message={error} />
  </div>
</form>
