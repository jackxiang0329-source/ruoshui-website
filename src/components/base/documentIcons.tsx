import type { ReactNode } from 'react'

const DocumentIcon = ({ children }: { children: ReactNode }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
)

export const IconExportDocument16 = () => (
  <DocumentIcon>
    <path d="M13 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6l5 5v3M12 3v5h5M8 12h4M8 16h2" />
    <path d="M17.5 13v7m-3-3 3 3 3-3" />
  </DocumentIcon>
)

export const IconOrganizeDocument16 = () => (
  <DocumentIcon>
    <path d="M4 6h8M4 11h6M4 16h8M4 21h11" />
    <path d="M18 3c0 3.3 1.7 5 5 5-3.3 0-5 1.7-5 5 0-3.3-1.7-5-5-5 3.3 0 5-1.7 5-5Z" />
  </DocumentIcon>
)

export const IconRestoreDocument16 = () => (
  <DocumentIcon>
    <path d="M4 11a8 8 0 1 1 3.1 7.4M4 5v6h6M12 8v4l2.5 1.5" />
  </DocumentIcon>
)

export const IconTextDocument16 = () => (
  <DocumentIcon>
    <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v6h6M8 12h8M8 15.5h8M8 19h4" />
  </DocumentIcon>
)

export const IconTypesetDocument16 = () => (
  <DocumentIcon>
    <path d="M5 5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM14 3v5h5" />
    <path d="M15 11H9l3 3-3 3h6" />
  </DocumentIcon>
)

export const IconPreviewDocument16 = () => (
  <DocumentIcon>
    <path d="M2 12s3.6-5.5 10-5.5S22 12 22 12s-3.6 5.5-10 5.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="2.5" />
  </DocumentIcon>
)

export const IconPhotoLibrary16 = () => (
  <DocumentIcon>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="15.5" cy="9" r="1.2" />
    <path d="m4 16 4.5-4.5 4 4 2-2 5.5 5.5" />
  </DocumentIcon>
)

export const IconCamera16 = () => (
  <DocumentIcon>
    <path d="M5 7h3l1.5-2.5h5L16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </DocumentIcon>
)
