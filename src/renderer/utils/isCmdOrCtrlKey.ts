/** The keys a shortcut test reads, on a React event as on a DOM one. */
type PressedKeys = Pick<
  KeyboardEvent,
  'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'
>;

/** `key` with ⌘ on macOS, Ctrl elsewhere, and neither Alt nor Shift: a `CmdOrCtrl` accelerator. */
export function isCmdOrCtrlKey(event: PressedKeys, key: string): boolean {
  return (
    event.key.toLowerCase() === key &&
    (window.isMac ? event.metaKey : event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey
  );
}
