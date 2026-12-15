import { useCallback, useState } from "react";
import { I18nProvider, LangToggle, useT } from "./i18n";
import RagChat from "./components/RagChat";
import KnowledgeBaseSummary from "./components/KnowledgeBaseSummary";
import DocumentBrowser from "./components/DocumentBrowser";
import { useConversationId } from "./conversation";
import "./App.css";

export default function App() {
  return (
    <I18nProvider>
      <LangToggle />
      <AppInner />
    </I18nProvider>
  );
}

function AppInner() {
  const { t } = useT();
  const conversationId = useConversationId();
  const [documentBrowserOpen, setDocumentBrowserOpen] = useState(false);
  const [initialDocId, setInitialDocId] = useState<string | undefined>();

  const openDocumentBrowser = useCallback((docId?: string) => {
    setInitialDocId(docId);
    setDocumentBrowserOpen(true);
  }, []);

  const closeDocumentBrowser = useCallback(() => {
    setDocumentBrowserOpen(false);
  }, []);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <div className="brand-mark" />
          <div className="brand-text">
            <h1>{t("app.title")}</h1>
            <p>{t("app.subtitle")}</p>
          </div>
        </div>
      </header>
      <main className="app-main">
        <KnowledgeBaseSummary
          conversationId={conversationId}
          onOpenDocuments={openDocumentBrowser}
        />
        <RagChat onOpenDocument={openDocumentBrowser} />
      </main>
      <DocumentBrowser
        open={documentBrowserOpen}
        initialDocId={initialDocId}
        conversationId={conversationId}
        onClose={closeDocumentBrowser}
      />
    </div>
  );
}
