export function androidBackAction(path: string, overlayOpen: boolean): 'close-overlay' | 'library' | 'exit' {
  if (overlayOpen) return 'close-overlay';
  return path === '/' || path === '/biblioteca' ? 'exit' : 'library';
}