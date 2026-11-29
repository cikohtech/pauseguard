import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Icon } from '@/components/icons/Icon'
import { button, iconButton } from '@/components/m3/styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { usePortalContainer } from '@/customer/portal'

/**
 * A long answer or a pasted chat, full screen (M3 full-screen dialog): the same text as the field
 * it came from, edited in place, so closing it never loses anything. "Done" and back both close it.
 */
export function TextEditorSheet({
  open,
  onOpenChange,
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  clipboard = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  label: string
  value: string
  onChange: (value: string) => void
  maxLength: number
  placeholder?: string
  /** Offer "Paste from clipboard" (the pasted-message field). */
  clipboard?: boolean
}) {
  const { t } = useTranslation()
  const container = usePortalContainer()
  const area = useRef<HTMLTextAreaElement>(null)
  const canPaste = clipboard && typeof navigator !== 'undefined' && !!navigator.clipboard?.readText

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (!text) return
      const el = area.current
      const start = el?.selectionStart ?? value.length
      const end = el?.selectionEnd ?? value.length
      onChange((value.slice(0, start) + text + value.slice(end)).slice(0, maxLength))
      requestAnimationFrame(() => {
        const at = Math.min(start + text.length, maxLength)
        el?.focus()
        el?.setSelectionRange(at, at)
      })
    } catch {
      area.current?.focus() // permission refused: the keyboard's own paste still works
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        container={container}
        side="full"
        data-testid="text-editor"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          const el = area.current
          el?.focus()
          el?.setSelectionRange(el.value.length, el.value.length)
        }}
      >
        <header className="pt-sat shrink-0 border-b border-outline-variant/60 bg-surface">
          <div className="flex h-16 items-center gap-1 px-1">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label={t('customer.checkin.done')}
              className={iconButton('standard', 'text-on-surface')}
            >
              <Icon name="close_fullscreen" />
            </button>
            <DialogTitle className="min-w-0 flex-1 truncate px-1 text-title-l font-normal">{label}</DialogTitle>
            <button type="button" onClick={() => onOpenChange(false)} className={button('text', 'md', 'mr-1')}>
              {t('customer.checkin.done')}
            </button>
          </div>
        </header>
        <DialogDescription className="sr-only">{placeholder}</DialogDescription>
        <textarea
          ref={area}
          aria-label={label}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-0 flex-1 resize-none bg-surface px-5 py-4 text-body-l leading-relaxed text-on-surface caret-primary placeholder:text-on-surface-variant/70 focus-visible:outline-none"
        />
        <div className="flex shrink-0 items-center gap-2 border-t border-outline-variant/60 bg-surface-container-low px-4 pt-2 pb-safe">
          {canPaste && (
            <button type="button" onClick={() => void pasteFromClipboard()} className={button('tonal', 'sm')}>
              <Icon name="content_paste" />
              {t('customer.checkin.pasteClipboard')}
            </button>
          )}
          <span className="ml-auto text-body-s text-on-surface-variant tabular-nums">
            {t('customer.checkin.chars', { count: value.length, max: maxLength })}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
