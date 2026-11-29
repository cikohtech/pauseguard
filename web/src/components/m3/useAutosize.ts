import { useLayoutEffect, type RefObject } from 'react'

/**
 * Grows a <textarea> with its text (its `rows` stay the minimum) up to `maxPx`, then it scrolls,
 * the way a chat app's compose box does. Measures on mount and whenever `value` changes.
 */
export function useAutosize(ref: RefObject<HTMLTextAreaElement | null>, value: string, maxPx: number) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = ''
    if (el.scrollHeight === 0) return // not laid out (hidden, or a test DOM)
    const border = el.offsetHeight - el.clientHeight
    const needed = el.scrollHeight + border
    el.style.height = `${Math.min(needed, maxPx)}px`
    el.style.overflowY = needed > maxPx ? 'auto' : 'hidden'
  }, [ref, value, maxPx])
}
