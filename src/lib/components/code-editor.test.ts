import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import CodeEditor from './CodeEditor.svelte'

let target: HTMLDivElement
let instance: ReturnType<typeof mount> | null = null

beforeEach(() => {
  target = document.createElement('div')
  document.body.appendChild(target)
})

afterEach(async () => {
  if (instance) {
    await unmount(instance)
    instance = null
  }
  target.remove()
})

async function render(props: Record<string, unknown> = {}): Promise<void> {
  let ready!: () => void
  const readyPromise = new Promise<void>(resolve => {
    ready = resolve
  })
  instance = mount(CodeEditor, {
    target,
    props: { content: 'hello', onReady: ready, ...props },
  })
  flushSync()
  await readyPromise
  flushSync()
}

describe('CodeEditor textbox role', () => {
  it('exposes the role and label once on the CodeMirror content', async () => {
    await render({ editorAriaLabel: 'Body' })
    const textboxes = target.querySelectorAll('[role="textbox"]')
    const content = target.querySelector('.cm-content')
    expect(textboxes).toHaveLength(1)
    expect(textboxes[0]).toBe(content)
    expect(content?.getAttribute('aria-label')).toBe('Body')
    const wrapper = content?.closest('.cm-editor')?.parentElement
    expect(wrapper?.hasAttribute('role')).toBe(false)
    expect(wrapper?.hasAttribute('aria-label')).toBe(false)
  })

  it('draws a visible focus outline on the focused editor', async () => {
    await render()
    const editor = target.querySelector('.cm-editor') as HTMLElement
    editor.classList.add('cm-focused')
    const style = getComputedStyle(editor)
    expect(style.outlineStyle).toBe('solid')
    expect(style.outlineWidth).toBe('2px')
    expect(style.outlineOffset).toBe('-2px')
  })
})
