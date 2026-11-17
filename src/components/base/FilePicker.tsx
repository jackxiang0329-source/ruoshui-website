import clsx from 'clsx'
import type { ReactNode } from 'react'
import styles from './FilePicker.module.css'

export const FilePicker = ({
  label,
  children,
  className,
  accept,
  capture,
  multiple,
  disabled,
  onFiles,
}: {
  label: string
  children: ReactNode
  className?: string
  accept?: string
  capture?: 'user' | 'environment'
  multiple?: boolean
  disabled?: boolean
  onFiles: (files: File[]) => void
}) => (
  <label className={clsx(styles.picker, className)} title={label}>
    <span className={styles.content} aria-hidden="true">
      {children}
    </span>
    <input
      className={styles.input}
      aria-label={label}
      type="file"
      accept={accept}
      capture={capture}
      multiple={multiple}
      disabled={disabled}
      onChange={({ currentTarget }) => {
        const files = Array.from(currentTarget.files ?? [])
        currentTarget.value = ''
        if (files.length) {
          onFiles(files)
        }
      }}
    />
  </label>
)
