import assert from 'node:assert/strict'
import test from 'node:test'
import { readNotes, renderMarkdown, setNote, setTask } from '../src/markdown.ts'
import { countText } from '../src/wordcount.ts'

test('counts Unicode graphemes and separates paragraphs at blank lines', () => {
  assert.deepEqual(countText('Halo! 👩‍💻\r\n \r\nCafé.'), {
    Words: 2,
    Characters: 15,
    'Characters without whitespace': 11,
    Sentences: 2,
    Paragraphs: 2,
    Lines: 3,
  })
  assert.ok(Object.values(countText('')).every(value => value === 0))
})

test('renders Markdown formatting and only permits embedded raster images', () => {
  const html = renderMarkdown('# Title\n\n**Bold** <script>alert(1)</script>\n\n![Remote](https://example.com/image.png)\n\n![Local](data:image/png;base64,AAAA)\n\n[x](javascript:alert(1))')
  assert.match(html, /<h1>Title<\/h1>/)
  assert.match(html, /<strong>Bold<\/strong>/)
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /<p>Remote<\/p>/)
  assert.match(html, /<img src="data:image\/png;base64,AAAA"/)
  assert.doesNotMatch(html, /<script|href="javascript:|src="https:/)
})

test('renders task markers as checkboxes only when asked', () => {
  const source = '- [ ] one\n- [x] two\n\n[ ] Lulus [ ] Gagal. Catatan:\n\n| A |\n| --- |\n| [x] cell |'
  const html = renderMarkdown(source, { tasks: true })
  assert.equal(html.match(/type="checkbox"/g)?.length, 5)
  assert.match(html, /class="lead" data-task="1" aria-label="two" checked>/)
  assert.match(html, /data-task="2" aria-label="Lulus"> Lulus <input type="checkbox" data-task="3"/)
  assert.doesNotMatch(renderMarkdown(source), /checkbox/)
})

test('leaves markers in code, links, escapes, and words alone', () => {
  const source = '`[ ]` items[x] \\[ ]\n\n```\n- [x] code\n```\n\n[ ](https://example.com/[x]) [a [x] b](#c)'
  const html = renderMarkdown(source, { tasks: true })
  assert.doesNotMatch(html, /checkbox/)
  assert.equal(html, renderMarkdown(source))
})

test('ticking a task changes only its marker', () => {
  const source = '\uFEFF- [ ] a\r\n> 1. [X] b\r\n`[ ]` [ ] c [ ] d\r\n'
  const ids = [...renderMarkdown(source, { tasks: true }).matchAll(/data-task="(\d+)"/g)].map(match => Number(match[1]))
  assert.deepEqual(ids, [0, 1, 3, 4])
  assert.equal(setTask(source, 0, true), source.replace('- [ ] a', '- [x] a'))
  assert.equal(setTask(source, 1, false), source.replace('[X]', '[ ]'))
  assert.equal(setTask(source, 4, true), source.replace('[ ] d', '[x] d'))
})

test('notes after a checkbox are editable and stay on their own line', () => {
  const source = '# T\r\n\r\n[ ] Lulus [ ] Gagal. Catatan:\r\n**[x]** ok. **Catatan:** lama  \r\nCatatan: tanpa ceklis\r\n'
  assert.deepEqual(readNotes(source), ['', 'lama'])
  const html = renderMarkdown(source, { tasks: true })
  assert.equal(html.match(/class="note"/g)?.length, 2)
  assert.match(html, /<strong>Catatan:<\/strong> <input/)
  const typed = 'error [x] *tebal* `a` <b> qa.admin_2 \\'
  const changed = setNote(source, 0, typed)
  assert.equal(readNotes(changed)[0], typed)
  assert.equal(changed.split('\r\n').length, source.split('\r\n').length)
  assert.equal(changed.replace(/Gagal\. Catatan:.*/, 'Gagal. Catatan:'), source)
  const after = renderMarkdown(changed, { tasks: true })
  assert.equal(after.match(/type="checkbox"/g)?.length, 3)
  assert.equal(after, html)
  assert.equal(setTask(changed, 2, false), changed.replace('**[x]**', '**[ ]**'))
  assert.equal(setNote(source, 1, ''), source.replace(' lama  ', '  '))
})

test('a note inside a code block stays as written', () => {
  const source = '```\n[ ] x Catatan:  isi\n```'
  assert.equal(renderMarkdown(source, { tasks: true }), renderMarkdown(source))
})
