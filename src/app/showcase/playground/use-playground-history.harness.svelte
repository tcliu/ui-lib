<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { usePlaygroundHistory, type PlaygroundHistory } from './use-playground-history.svelte'

  export interface PlaygroundHistoryHarnessApi {
    state: () => { value: string; items: string[]; hidden: Set<string>; nested: { text: string } }
    setValue: (value: string) => void
    addItem: (item: string) => void
    setHidden: (hidden: Set<string>) => void
    setNested: (text: string) => void
    setMixed: () => void
    history: PlaygroundHistory
    writeCount: () => number
  }

  interface Props {
    ready: (api: PlaygroundHistoryHarnessApi) => void
    resolveScope?: (scope: string) => string
  }

  let { ready, resolveScope }: Props = $props()
  const initialResolveScope = untrack(() => resolveScope)

  let value = $state('a')
  let items = $state<string[]>([])
  let hidden = $state(new Set<string>())
  let nested = $state({ text: 'start' })
  let writes = 0

  const history = usePlaygroundHistory({
    read: () => ({ value, items, hidden, nested }),
    write: next => {
      writes += 1
      value = next.value
      items = next.items
      hidden = next.hidden
      nested = next.nested
    },
    ...(initialResolveScope ? { resolveScope: initialResolveScope } : {}),
  })

  onMount(() => {
    ready({
      state: () => ({ value, items, hidden, nested }),
      setValue: next => {
        value = next
      },
      addItem: item => {
        items = [...items, item]
      },
      setHidden: next => {
        hidden = next
      },
      setNested: text => {
        nested.text = text
      },
      setMixed: () => {
        value = 'c'
        items = [...items, 'two']
      },
      history,
      writeCount: () => writes,
    })
  })
</script>

<p>{value}</p>
