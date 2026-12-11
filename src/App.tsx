import { I18nProvider, LangToggle, useT } from "./i18n";
import RagChat from "./components/RagChat";
import KnowledgeBaseSummary from "./components/KnowledgeBaseSummary";
import GitHubLink from "./components/GitHubLink";
import DeployLink from "./components/DeployLink";
import { useConversationId } from "./conversation";
import "./App.css";

export default function App() {
  return (
    <I18nProvider>
      <LangToggle />
      <AppInner />
      <GitHubLink />
      <DeployLink />
    </I18nProvider>
  );
}

function AppInner() {
  const { t } = useT();
  const conversationId = useConversationId();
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
        <KnowledgeBaseSummary conversationId={conversationId} />
        <RagChat />
      </main>
    </div>
  );
}
