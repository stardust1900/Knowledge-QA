const en = {
  // App header
  "app.title": "Enterprise RAG Agent",
  "app.subtitle": "Traceable Q&A powered by enterprise knowledge base",

  // Knowledge Base Summary
  "kb.title": "Knowledge Base",
  "kb.documents": "Documents",
  "kb.pages": "Pages",
  "kb.dataSize": "Data Size",
  "kb.indexed": "Indexed",
  "kb.entries": "entries",
  "kb.retry": "Retry",
  "kb.viewDocuments": "View knowledge base documents",

  // RagChat
  "chat.title": "Knowledge Query",
  "chat.newSession": "New Session",
  "chat.loadingHistory": "Loading conversation history...",
  "chat.emptyTitle": "Ask about your knowledge base",
  "chat.emptyDesc": "Query documents with full citation traceability",
  "chat.placeholder": "Ask a question about your documents...",
  "chat.streaming": "Retrieving & generating...",
  "chat.stop": "Stop",
  "chat.you": "You",
  "chat.agent": "Agent",
  "chat.error": "Request failed. Please check if the backend service is running.",
  "chat.stopped": "⏹ *Generation stopped*",
  "chat.quotaPlaceholder": "Daily question limit reached",

  // Daily question quota
  "quota.remaining": "Today",
  "quota.unit": "left",
  "quota.exhausted": "You've used all 3 questions today. Resets at 00:00 tomorrow.",

  // Preset questions
  "preset.1": "How should we understand “The Tao that can be told is not the eternal Tao”?",
  "preset.2": "What does “governing by non-action” mean in the Tao Te Ching?",

  // Citation
  "citation.badge": "VERIFIED SOURCE",
  "citation.id": "ID:",
  "citation.range": "Range:",
  "citation.chars": "Chars:",
  "citation.page": "Page",
  "citation.expand": "Expand",
  "citation.collapse": "Collapse",
  "citation.unknownDoc": "Unknown Document",
  "citation.openDocument": "Preview document",

  // Document browser
  "documentBrowser.eyebrow": "Knowledge Base",
  "documentBrowser.title": "Documents",
  "documentBrowser.close": "Close",
  "documentBrowser.documents": "Documents",
  "documentBrowser.search": "Search document names...",
  "documentBrowser.loading": "Loading documents...",
  "documentBrowser.loadError": "Failed to load documents",
  "documentBrowser.empty": "No matching documents",
  "documentBrowser.selectDoc": "Select a document to preview its original file",
  "documentBrowser.noSelection": "Select a document",
  "documentBrowser.missingSource": "This document has no source file. Run npm run prepare-rag again.",
  "documentBrowser.previewError": "Failed to preview the original file",
  "documentBrowser.previewLoading": "Loading preview...",
  "documentBrowser.unsupported": "This format cannot be previewed in the browser. Open the original file instead.",
  "documentBrowser.openOriginal": "Open original",
  "documentBrowser.download": "Download",
  "documentBrowser.pages": "pages",
  "documentBrowser.truncated": "Large file: showing the first 200,000 characters",

  // Aria labels (button hover/screen-reader)
  "aria.refreshStats": "Refresh stats",
  "aria.clearConversation": "Clear conversation",
  "aria.copyContent": "Copy content",
  "aria.quota": "Questions remaining today",

  // Language toggle
  "lang.switch": "中文",

  // ─── Floating bottom-right action badges ─────────────────────────────
  "floatingLink.deploy": "Deploy",
  "floatingLink.github": "GitHub",
} as const;

export default en;
