import { useImperativeHandle, useRef, type ComponentProps } from 'react'

import { useAutosize } from '@/components/m3/useAutosize'

/** A <textarea> that grows with its text up to `maxHeight` px (see useAutosize). */
export function AutosizeTextarea({
  maxHeight,
  ref,
  value,
  ...props
}: Omit<ComponentProps<'textarea'>, 'value'> & { value: string; maxHeight: number }) {
  const inner = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => inner.current!, [])
  useAutosize(inner, value, maxHeight)
  return <textarea ref={inner} value={value} {...props} />
}
