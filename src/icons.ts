/** Line icons for the action bar, drawn to match the rounded type. */
const PATHS = {
  hint: '<path d="M12 3a6.5 6.5 0 0 0-3.8 11.8c.6.5.8 1.1.8 1.8h6c0-.7.2-1.3.8-1.8A6.5 6.5 0 0 0 12 3Z"/><path d="M9.7 20h4.6"/>',
  seeds:
    '<path d="M12 21v-8"/><path d="M12 13c0-4.2-2.8-6.6-7.5-6.6 0 4.6 2.8 6.6 7.5 6.6Z"/><path d="M12 11c0-4.2 2.8-6.8 7.5-6.8 0 4.7-2.8 6.8-7.5 6.8Z"/>',
  well: '<path d="M12 3.2c3.7 4.3 6 7.3 6 10.3a6 6 0 0 1-12 0c0-3 2.3-6 6-10.3Z"/><path d="M9.2 14a3 3 0 0 0 2.6 2.7"/>',
  basket:
    '<path d="M4 10.5h16l-1.7 8.6a1.7 1.7 0 0 1-1.7 1.4H7.4a1.7 1.7 0 0 1-1.7-1.4Z"/><path d="M7 10.5a5 6.5 0 0 1 10 0"/><path d="M10 14v3.2M14 14v3.2"/>',
  book: '<path d="M12 6.4C10.3 5 8 4.4 4.5 4.4v13.8c3.5 0 5.8.6 7.5 2 1.7-1.4 4-2 7.5-2V4.4c-3.5 0-5.8.6-7.5 2Z"/><path d="M12 6.4v13.8"/>',
  shop: '<path d="M12 20V6"/><path d="M6 11.5 12 5.2l6 6.3"/><path d="M7 20h10"/>',
} as const
export function placeIcons() {
  for (const [id, path] of Object.entries(PATHS))
    document
      .getElementById(id)
      ?.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`)
}
