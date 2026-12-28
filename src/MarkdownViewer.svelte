<script module lang="ts">
  // Kept at module level so the open document survives a trip back to Modules.
  const doc = $state({
    name: '',
    content: '',
    saved: '',
    edited: false,
    showSource: false,
    saving: 0,
    savedAt: '',
    error: '',
  })
  let queue = Promise.resolve()
  let pause: ReturnType<typeof setTimeout> | undefined
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import { invoke, isTauri } from '@tauri-apps/api/core'
  import { readNotes, renderMarkdown, setNote, setTask } from './markdown'

  type Document = { name: string; content: string }

  let { example }: { example: string } = $props()
  const desktop = isTauri()
  let html = $derived(renderMarkdown(doc.content, { tasks: true }))
  let dirty = $derived(doc.content !== doc.saved)
  let tasks = $derived(html.match(/<input type="checkbox"[^>]*>/g) ?? [])
  let done = $derived(tasks.filter(task => task.endsWith(' checked>')).length)
  let status = $derived.by(() => {
    if (doc.saving) return 'Saving…'
    if (dirty) return doc.error ? 'Not saved' : 'Unsaved changes'
    if (!desktop || !doc.name) return ''
    return doc.savedAt ? `✓ Saved at ${doc.savedAt} (autosave on)` : '✓ Autosave on'
  })
  let article: HTMLElement
  let picker = $state<HTMLInputElement>()

  // Note boxes take their text from the source. The one being typed in is left alone.
  $effect(() => {
    void html
    const notes = readNotes(doc.content)
    for (const box of article.querySelectorAll<HTMLInputElement>('input.note')) {
      const value = notes[Number(box.dataset.note)] ?? ''
      if (box !== document.activeElement && box.value !== value) box.value = value
    }
  })

  function load(name: string, content: string) {
    clearTimeout(pause)
    Object.assign(doc, { name, content, saved: content, edited: false, savedAt: '', error: '' })
  }

  async function attempt(action: () => Promise<void>) {
    doc.error = ''
    try {
      await action()
    } catch (cause) {
      doc.error = String(cause)
    }
  }

  function open() {
    if (!desktop) return picker?.click()
    void attempt(async () => {
      const file = await invoke<Document | null>('open_markdown')
      if (file) load(file.name, file.content)
    })
  }

  async function pick() {
    const file = picker?.files?.[0]
    if (!file) return
    await attempt(async () => {
      const bytes = await file.arrayBuffer()
      load(file.name, new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
    })
    if (picker) picker.value = ''
  }

  function reload() {
    void attempt(async () => {
      const file = await invoke<Document>('reload_markdown')
      load(file.name, file.content)
    })
  }

  // Saves run one at a time so quick clicks cannot overtake each other.
  function save() {
    clearTimeout(pause)
    doc.saving++
    queue = queue.then(() => attempt(write)).finally(() => { doc.saving-- })
  }

  async function write() {
    const content = doc.content
    if (!desktop) {
      const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }))
      const link = Object.assign(document.createElement('a'), { href: url, download: doc.name || 'notes.md' })
      link.click()
      URL.revokeObjectURL(url)
    } else if (doc.name) {
      if (content === doc.saved) return
      await invoke('save_markdown', { content, expected: doc.saved })
    } else {
      const name = await invoke<string | null>('save_markdown_as', { content })
      if (!name) return
      doc.name = name
    }
    doc.saved = content
    doc.edited = false
    doc.savedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  function type(event: Event & { currentTarget: HTMLTextAreaElement }) {
    // A textarea reports LF only; keep the file's own line endings.
    const value = event.currentTarget.value
    doc.content = doc.content.includes('\r\n') ? value.replaceAll('\n', '\r\n') : value
    doc.edited = true
  }

  async function toggle(event: Event) {
    const box = event.target
    if (!(box instanceof HTMLInputElement) || !box.dataset.task) return
    const task = Number(box.dataset.task)
    doc.content = setTask(doc.content, task, box.checked)
    // Unsaved source edits wait for an explicit Save.
    if (desktop && doc.name && !doc.edited) save()
    await tick()
    article.querySelector<HTMLInputElement>(`input[data-task="${task}"]`)?.focus()
  }

  // A note is saved shortly after typing stops, and at once when its box is left.
  function note(event: Event) {
    const box = event.target
    if (!(box instanceof HTMLInputElement) || !box.dataset.note) return
    doc.content = setNote(doc.content, Number(box.dataset.note), box.value)
    clearTimeout(pause)
    if (!desktop || !doc.name || doc.edited) return
    if (event.type === 'change') save()
    else pause = setTimeout(save, 700)
  }

  function shortcut(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    if (dirty) save()
  }
</script>

<svelte:window onkeydown={shortcut} onclick={(event) => {
  if (event.target instanceof Element && event.target.closest('.markdown-document a')) event.preventDefault()
}} />

<div class="viewer-bar">
  <button class="primary" disabled={dirty || doc.saving > 0} onclick={open}>Open file</button>
  <button disabled={!dirty || doc.saving > 0} onclick={save}>{!desktop ? 'Download' : doc.name && !dirty ? 'Saved' : 'Save'}</button>
  {#if desktop && doc.name}<button disabled={doc.saving > 0} onclick={reload}>{dirty ? 'Discard and reload' : 'Reload'}</button>
  {:else if dirty}<button onclick={() => load(doc.name, doc.saved)}>Discard changes</button>{/if}
  <button aria-pressed={doc.showSource} onclick={() => (doc.showSource = !doc.showSource)}>{doc.showSource ? 'Hide source' : 'Show source'}</button>
  <button disabled={dirty} onclick={() => load('', example)}>Example</button>
  <button disabled={dirty || !doc.content} onclick={() => load('', '')}>Close file</button>
  <span class="viewer-status" role="status">
    {#if status}<strong class:unsaved={dirty}>{status}</strong>{' · '}{/if}{doc.name || 'No file'}{tasks.length ? ` · ${done} of ${tasks.length} done` : ''}
  </span>
  {#if !desktop}<input type="file" accept=".md,.markdown,.mdown,.txt" hidden bind:this={picker} onchange={pick} />{/if}
</div>

{#if doc.error}<div class="error" role="alert">{doc.error}</div>{/if}

<div class="panels" class:single={!doc.showSource}>
  {#if doc.showSource}
    <div class="panel">
      <div class="panel-bar"><label for="source">Source</label></div>
      <textarea id="source" value={doc.content} oninput={type} spellcheck="false" placeholder="Paste Markdown here…"></textarea>
    </div>
  {/if}
  <div class="panel markdown-panel">
    <div class="panel-bar">Preview</div>
    {#if !doc.content.trim()}<div class="empty">Open a Markdown file, or show the source and paste text.</div>{/if}
    <article class="markdown-document" bind:this={article} onchange={(event) => { note(event); void toggle(event) }} oninput={note}>
      <!-- MarkdownIt escapes raw HTML and validates link schemes. -->
      {@html html}
    </article>
  </div>
</div>
