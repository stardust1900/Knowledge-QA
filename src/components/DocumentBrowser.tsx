import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  fetchRagStats,
  getDocumentFileUrl,
  type RagDocument,
} from "../api";
import { useT } from "../i18n";
import "./DocumentBrowser.css";

interface Props {
  open: boolean;
  initialDocId?: string;
  conversationId: string;
  onClose: () => void;
}

type PreviewKind = "pdf" | "docx" | "text" | "unsupported" | "none";

const TEXT_PREVIEW_LIMIT = 200_000;

function getPreviewKind(doc: RagDocument | null): PreviewKind {
  if (!doc) return "none";
  const sourceExt = doc.sourceFile?.split(".").pop() ?? "";
  const type = (doc.docType || sourceExt).toLowerCase();
  if (type === "pdf") return "pdf";
  if (type === "docx" || type === "doc") return "docx";
  if (type === "txt" || type === "md" || type === "markdown") return "text";
  return "unsupported";
}

function formatBytes(bytes?: number) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentBrowser({
  open,
  initialDocId,
  conversationId,
  onClose,
}: Props) {
  const { t } = useT();
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(initialDocId ?? "");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState("");
  const [textTruncated, setTextTruncated] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const docxRef = useRef<HTMLDivElement | null>(null);

  const selectedDoc =
    documents.find((doc) => doc.docId === selectedId) ?? null;
  const previewKind = getPreviewKind(selectedDoc);
  const sourceUrl = selectedDoc?.sourceFile
    ? getDocumentFileUrl(selectedDoc.sourceFile)
    : "";

  const filteredDocuments = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return documents;
    return documents.filter((doc) =>
      `${doc.docName} ${doc.docId}`.toLowerCase().includes(normalized),
    );
  }, [documents, query]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(frame);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setStatsLoading(true);
    setStatsError(null);

    fetchRagStats(conversationId, controller.signal)
      .then((data) => {
        const list = (data.documents ?? []).filter((doc) => doc.docId);
        setDocuments(list);
        setSelectedId((current) => {
          if (initialDocId && list.some((doc) => doc.docId === initialDocId)) {
            return initialDocId;
          }
          if (current && list.some((doc) => doc.docId === current)) {
            return current;
          }
          return list[0]?.docId ?? "";
        });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setStatsError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setStatsLoading(false);
      });

    return () => controller.abort();
  }, [open, conversationId, initialDocId]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
  }, [open]);

  useEffect(() => {
    setPreviewError(null);
    setTextContent("");
    setTextTruncated(false);
    if (docxRef.current) docxRef.current.innerHTML = "";
    const canPreview =
      Boolean(selectedDoc) &&
      Boolean(sourceUrl) &&
      previewKind !== "unsupported" &&
      previewKind !== "none";
    setPreviewLoading(canPreview);
  }, [selectedDoc?.docId, previewKind, sourceUrl]);

  useEffect(() => {
    if (!open || !selectedDoc || !sourceUrl) return;
    if (previewKind !== "docx" && previewKind !== "text") return;

    const controller = new AbortController();
    const container = docxRef.current;
    setPreviewError(null);
    setPreviewLoading(true);

    const request = fetch(sourceUrl, { signal: controller.signal });
    const task =
      previewKind === "text"
        ? request
            .then((res) => {
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              return res.text();
            })
            .then((text) => {
              if (controller.signal.aborted) return;
              setTextContent(text.slice(0, TEXT_PREVIEW_LIMIT));
              setTextTruncated(text.length > TEXT_PREVIEW_LIMIT);
            })
        : request
            .then((res) => {
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              return res.blob();
            })
            .then((blob) => import("docx-preview").then(({ renderAsync }) => {
              if (controller.signal.aborted || !container) return;
              return renderAsync(blob, container, undefined, {
                className: "docx-preview",
                inWrapper: true,
                breakPages: true,
                ignoreLastRenderedPageBreak: true,
              });
            }));

    task
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setPreviewError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });

    return () => {
      controller.abort();
      if (container) container.innerHTML = "";
    };
  }, [open, selectedDoc?.docId, previewKind, sourceUrl]);

  if (!open) return null;

  const renderPreview = () => {
    if (!selectedDoc) {
      return (
        <div className="doc-preview-empty">
          <span className="doc-preview-empty-icon">◇</span>
          <p>{t("documentBrowser.selectDoc")}</p>
        </div>
      );
    }

    if (!sourceUrl) {
      return (
        <div className="doc-preview-state">
          <p>{t("documentBrowser.missingSource")}</p>
        </div>
      );
    }

    if (previewError) {
      return (
        <div className="doc-preview-state doc-preview-state--error">
          <p>{t("documentBrowser.previewError")}</p>
          <span>{previewError}</span>
          <a href={sourceUrl} target="_blank" rel="noreferrer">
            {t("documentBrowser.openOriginal")}
          </a>
        </div>
      );
    }

    if (previewKind === "pdf") {
      return (
        <iframe
          key={sourceUrl}
          className="doc-preview-frame"
          src={sourceUrl}
          title={selectedDoc.docName}
          onLoad={() => setPreviewLoading(false)}
        />
      );
    }

    if (previewKind === "docx") {
      return (
        <div className="docx-scroll">
          <div ref={docxRef} className="docx-container" />
        </div>
      );
    }

    if (previewKind === "text") {
      return (
        <div className="doc-text-scroll">
          {textTruncated && (
            <div className="doc-text-note">{t("documentBrowser.truncated")}</div>
          )}
          <pre className="doc-text-preview">{textContent}</pre>
        </div>
      );
    }

    return (
      <div className="doc-preview-state">
        <p>{t("documentBrowser.unsupported")}</p>
        <a href={sourceUrl} target="_blank" rel="noreferrer">
          {t("documentBrowser.openOriginal")}
        </a>
      </div>
    );
  };

  return createPortal(
    <div
      className="doc-browser-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="doc-browser-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-browser-title"
      >
        <header className="doc-browser-topbar">
          <div>
            <span className="doc-browser-eyebrow">{t("documentBrowser.eyebrow")}</span>
            <h2 id="doc-browser-title">{t("documentBrowser.title")}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="doc-browser-close"
            onClick={onClose}
            title={t("documentBrowser.close")}
            aria-label={t("documentBrowser.close")}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        <div className="doc-browser-layout">
          <aside className="doc-browser-sidebar">
            <div className="doc-browser-sidebar-head">
              <span>{t("documentBrowser.documents")}</span>
              <span className="doc-browser-count">{documents.length}</span>
            </div>
            <div className="doc-browser-search">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="11" cy="11" r="7" />
                <line x1="16.5" y1="16.5" x2="21" y2="21" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("documentBrowser.search")}
                aria-label={t("documentBrowser.search")}
              />
            </div>

            <div className="doc-browser-list">
              {statsLoading && (
                <div className="doc-browser-list-state">
                  <span className="doc-browser-spinner" />
                  {t("documentBrowser.loading")}
                </div>
              )}
              {!statsLoading && statsError && (
                <div className="doc-browser-list-state doc-browser-list-state--error">
                  <span>{t("documentBrowser.loadError")}</span>
                  <span>{statsError}</span>
                </div>
              )}
              {!statsLoading && !statsError && filteredDocuments.length === 0 && (
                <div className="doc-browser-list-state">
                  {t("documentBrowser.empty")}
                </div>
              )}
              {!statsLoading &&
                !statsError &&
                filteredDocuments.map((doc) => (
                  <button
                    key={doc.docId}
                    type="button"
                    className={`doc-browser-item ${
                      doc.docId === selectedId ? "doc-browser-item--active" : ""
                    }`}
                    onClick={() => setSelectedId(doc.docId)}
                  >
                    <span className="doc-browser-item-icon">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                        <polyline points="14,2 14,8 20,8" />
                      </svg>
                    </span>
                    <span className="doc-browser-item-body">
                      <span className="doc-browser-item-name">{doc.docName}</span>
                      <span className="doc-browser-item-meta">
                        {(doc.docType || "file").toUpperCase()} · {doc.pageCount ?? doc.pages ?? 0}{" "}
                        {t("documentBrowser.pages")} · {formatBytes(doc.totalBytes)}
                      </span>
                    </span>
                  </button>
                ))}
            </div>
          </aside>

          <section className="doc-browser-preview">
            <div className="doc-preview-head">
              <div className="doc-preview-title">
                <h3>{selectedDoc?.docName || t("documentBrowser.noSelection")}</h3>
                {selectedDoc && (
                  <div className="doc-preview-meta">
                    <span className="doc-preview-badge">
                      {(selectedDoc.docType || "file").toUpperCase()}
                    </span>
                    <span>
                      {selectedDoc.pageCount ?? selectedDoc.pages ?? 0}{" "}
                      {t("documentBrowser.pages")}
                    </span>
                    <span>{formatBytes(selectedDoc.totalBytes)}</span>
                  </div>
                )}
              </div>
              {sourceUrl && (
                <div className="doc-preview-actions">
                  <a href={sourceUrl} target="_blank" rel="noreferrer">
                    {t("documentBrowser.openOriginal")}
                  </a>
                  <a href={sourceUrl} download={selectedDoc?.sourceFile}>
                    {t("documentBrowser.download")}
                  </a>
                </div>
              )}
            </div>

            <div className={`doc-preview-stage doc-preview-stage--${previewKind}`}>
              {renderPreview()}
              {previewLoading && (
                <div className="doc-preview-loading">
                  <span className="doc-browser-spinner" />
                  {t("documentBrowser.previewLoading")}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
