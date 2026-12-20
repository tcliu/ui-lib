<script lang="ts">
  import type { SizeInput } from '#lib/size-scale.js'
  import DashboardIcon from '#lib/icons/DashboardIcon.svelte'
  import GridIcon from '#lib/icons/GridIcon.svelte'
  import Tabs from './Tabs.svelte'

  interface Props {
    variant?: 'segmented' | 'footer'
    pathname?: string
    matchPath?: 'exact' | 'prefix'
    activePath?: string
    size?: SizeInput
    className?: string
    onSelect?: (path: string) => void
    paths?: 'default' | 'nested'
    withContent?: boolean
    withToolbar?: boolean
  }

  let {
    variant = 'segmented',
    pathname,
    matchPath = 'exact',
    activePath,
    size,
    className,
    onSelect,
    paths = 'default',
    withContent = false,
    withToolbar = false,
  }: Props = $props()
</script>

{#snippet dashboardIcon()}<DashboardIcon />{/snippet}
{#snippet gridIcon()}<GridIcon />{/snippet}
{#snippet overviewContent()}<p>Portfolios pane</p>{/snippet}
{#snippet detailContent()}<p>Detail pane</p>{/snippet}
{#snippet overviewToolbar()}<button type="button">Toolbar</button>{/snippet}

<Tabs
  tabs={[
    {
      label: 'Portfolios',
      path: '/portfolios',
      icon: dashboardIcon,
      content: withContent ? overviewContent : undefined,
      toolbar: withToolbar ? overviewToolbar : undefined,
    },
    {
      label: 'Options',
      path: paths === 'nested' ? '/portfolios/detail' : '/option-simulator',
      icon: gridIcon,
      content: withContent ? detailContent : undefined,
    },
  ]}
  state={null}
  {variant}
  {pathname}
  {matchPath}
  {activePath}
  {size}
  {className}
  {onSelect} />
