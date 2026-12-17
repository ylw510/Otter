/** Site-specific additions to the generic rewrite input selectors. */
export interface SiteAdapter {
  match(): boolean
  getInputBoxes(): HTMLElement[]
}
