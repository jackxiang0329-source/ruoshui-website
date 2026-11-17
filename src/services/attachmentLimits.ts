export const MAX_SIZE_MB = 50
export const MAX_PDF_PAGES = 500
export const MAX_COUNT = 50

export const attachmentLimits = {
  size: MAX_SIZE_MB,
  count: MAX_COUNT,
  pages: MAX_PDF_PAGES,
}

// A model request also includes conversation context and base64 expansion.
export const MODEL_ATTACHMENT_BYTES = 8 * 1024 * 1024
export const MODEL_TEXT_FILE_BYTES = 512 * 1024
export const MODEL_PDF_TEXT_CHARACTERS = 60_000
export const MODEL_PDF_SCAN_LIMIT = 10
