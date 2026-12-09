// The page's own content box is the layout ruler: while it is narrower or
// shorter than either threshold the shell presents its tabs, and a page wider
// and taller than both stacks its panes (unless the measured content does not
// fit; see `ShowcasePage`). The stylesheet's container query and the measured
// mirror both compare this pair, in the same unit (pixels), so the reported
// mode and the rendered mode cannot disagree.
//
// Width is the small-screen signal only: it is what a container query can know
// before layout, so a phone or portrait tablet paints tabs on the first frame.
// It is not a content ruler — the table gets the same width in both modes, so a
// wide container whose demo would not fit above the table tabs through the
// measured fit rule, not through a width breakpoint.
export const SHOWCASE_TABS_MAX_WIDTH = 768
export const SHOWCASE_TABS_MAX_HEIGHT = 640
