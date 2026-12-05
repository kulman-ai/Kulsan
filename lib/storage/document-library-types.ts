export const documentProviders = {
  "microsoft-sharepoint": "Microsoft OneDrive",
  "google-drive": "Google Drive",
} as const

export type DocumentProvider = keyof typeof documentProviders

export function isDocumentProvider(value: string): value is DocumentProvider {
  return Object.hasOwn(documentProviders, value)
}

export interface LinkedDocument {
  id: string
  name: string
  url: string
  modifiedAt: string | null
}

export interface DocumentAccount {
  id: string
  provider: DocumentProvider
  email: string
  syncedAt: string | null
  needsConnection: boolean
  documents: LinkedDocument[]
}

export interface DocumentLibrary {
  accounts: DocumentAccount[]
  available: DocumentProvider[]
}
