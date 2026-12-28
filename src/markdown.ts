import MarkdownIt from 'markdown-it'

const parser = new MarkdownIt({ html: false })
const renderImage = parser.renderer.rules.image!
const embeddedImage = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+=*$/i

parser.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const token = tokens[index]
  const src = token.attrGet('src')
  if (typeof src === 'string' && embeddedImage.test(src)) {
    return renderImage(tokens, index, options, env, renderer)
  }
  return parser.utils.escapeHtml(renderer.renderInlineAsText(token.children ?? [], options, env))
}

// "[ ]" or "[x]", unless escaped or glued to a word as in items[x].
const taskMarker = /(?<![\\\w])\[[ xX]\]/g
// While parsing, each marker's inner character is swapped for a private-use one that names it.
const slotBase = 0xf0000
// Notes are swapped out the same way, from another private-use plane.
const noteBase = 0x100000
const slot = /(\[[\u{F0000}-\u{FFFFD}]\]|[\u{100000}-\u{10FFFD}])/u
const slots = /( ?)([\u{F0000}-\u{10FFFD}]|%F[34]%[89AB][0-9A-F]%[89AB][0-9A-F]%[89AB][0-9A-F])/gu

// A note is whatever follows "Catatan:" or "Note:" on a line that has a checkbox.
const noteLine = /^(.*?(?<![\\\w])\[[ xX]\].*?\b(?:catatan|notes?)[ \t]*:(?:\*\*|__)?)(.*)$/i

function parseNote(line: string) {
  const match = noteLine.exec(line)
  if (!match || line.trimStart().startsWith('|')) return
  const [, before, rest] = match
  // Trailing spaces or a backslash are a Markdown line break, not part of the note.
  const end = /(?:[ \t]{2,}|(?<!\\)\\)?$/.exec(rest)![0]
  const text = rest.slice(0, rest.length - end.length).trim()
  if (text.search(taskMarker) >= 0) return
  return { before, rest, text, end }
}

// Calls change for every note line and keeps all other lines and line endings.
function mapNotes(markdown: string, change: (note: NonNullable<ReturnType<typeof parseNote>>, index: number) => string) {
  let index = 0
  return markdown.split(/(\r\n|\r|\n)/).map(part => {
    const note = parseNote(part)
    return note ? change(note, index++) : part
  }).join('')
}

const unescapeNote = (text: string) => text.replace(/\\([\\`*_[\]<&~])/g, '$1')
// Typed text must stay text: no formatting, links, HTML, or new checkboxes.
const escapeNote = (text: string) => text.replace(/[\\`*[\]<&~]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\$&')

export function readNotes(markdown: string) {
  const notes: string[] = []
  mapNotes(markdown, note => {
    notes.push(unescapeNote(note.text))
    return ''
  })
  return notes
}

export function setNote(markdown: string, target: number, value: string) {
  const text = escapeNote(value.replace(/[\r\n]+/g, ' ').trim())
  return mapNotes(markdown, (note, index) => {
    if (index !== target) return note.before + note.rest
    return `${note.before}${text && ' '}${text}${note.end}`
  })
}

type Task = { mark: string; label: string }

// Every marker that survives into ordinary text becomes a checkbox. Code and link text keep theirs.
parser.core.ruler.push('task_list', state => {
  const tasks = state.env.tasks as Task[] | undefined
  const notes = state.env.notes as string[]
  if (!tasks) return
  state.tokens.forEach((block, position) => {
    if (block.type !== 'inline' || !block.children) return
    const children: typeof block.children = []
    let links = 0
    for (const child of block.children) {
      if (child.type === 'link_open') links++
      if (child.type === 'link_close') links--
      if (child.type !== 'text' || links || !slot.test(child.content)) {
        children.push(child)
        continue
      }
      child.content.split(new RegExp(slot, 'gu')).forEach((part, index) => {
        if (!part) return
        const token = new state.Token(index % 2 ? 'html_inline' : 'text', '', 0)
        token.content = part
        const code = index % 2 ? part.codePointAt(part.startsWith('[') ? 1 : 0)! : 0
        const id = code - slotBase
        const task = tasks[id]
        if (code >= noteBase && notes[code - noteBase] !== undefined) {
          // The value is filled in by the viewer, so typing never re-renders the document.
          token.content = `<input type="text" class="note" data-note="${code - noteBase}" aria-label="Catatan" placeholder="Isi catatan…">`
        } else if (task) {
          const lead = !children.some(other => other.content)
          const item = lead && state.tokens[position - 1]?.type === 'paragraph_open' && state.tokens[position - 2]?.type === 'list_item_open'
          if (item) state.tokens[position - 2].attrJoin('class', 'task-item')
          token.content = `<input type="checkbox"${item ? ' class="lead"' : ''} data-task="${id}" aria-label="${parser.utils.escapeHtml(task.label)}"${task.mark === ' ' ? '' : ' checked'}>`
        }
        children.push(token)
      })
    }
    block.children = children
  })
})

export function renderMarkdown(markdown: string, options: { tasks?: boolean } = {}) {
  const source = markdown.replace(/^\uFEFF/, '')
  if (!options.tasks) return parser.render(source)
  const tasks: Task[] = []
  const notes: string[] = []
  const noted = mapNotes(source, note => {
    notes.push(note.rest.slice(0, note.rest.length - note.end.length))
    return `${note.before} ${String.fromCodePoint(noteBase + notes.length - 1)}${note.end}`
  })
  const marked = noted.replace(taskMarker, (marker, offset: number) => {
    const rest = noted.slice(offset + marker.length).split(/[\r\n]|\[[ xX]\]/)[0].replace(slots, '$1')
    tasks.push({ mark: marker[1], label: rest.replace(/[*_`|]/g, '').trim() || 'Task' })
    return `[${String.fromCodePoint(slotBase + tasks.length - 1)}]`
  })
  // Markers that did not become checkboxes get their original character back.
  return parser.render(marked, { tasks, notes }).replace(slots, (match, space: string, found: string) => {
    const code = (found.startsWith('%') ? decodeURIComponent(found) : found).codePointAt(0)!
    // A note that stayed text (in a code block, say) gets its own words and spacing back.
    if (code >= noteBase) return notes[code - noteBase] === undefined ? match : parser.utils.escapeHtml(notes[code - noteBase])
    const original = tasks[code - slotBase]?.mark
    if (original === undefined) return match
    return space + (found.startsWith('%') ? encodeURIComponent(original) : original)
  })
}

// Rewrites only the chosen marker, so line endings and all other text stay as they were.
export function setTask(markdown: string, task: number, checked: boolean) {
  let index = 0
  return markdown.replace(taskMarker, marker => (index++ === task ? (checked ? '[x]' : '[ ]') : marker))
}
