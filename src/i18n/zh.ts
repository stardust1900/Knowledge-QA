const zh = {
  // App header
  "app.title": "企业 RAG Agent",
  "app.subtitle": "基于企业知识库的可追溯问答",

  // Knowledge Base Summary
  "kb.title": "知识库",
  "kb.documents": "文档",
  "kb.pages": "页面",
  "kb.dataSize": "数据大小",
  "kb.indexed": "已索引",
  "kb.entries": "条目",
  "kb.retry": "重试",
  "kb.viewDocuments": "查看知识库文档",

  // RagChat
  "chat.title": "知识查询",
  "chat.newSession": "新会话",
  "chat.loadingHistory": "正在加载对话历史...",
  "chat.emptyTitle": "询问你的知识库",
  "chat.emptyDesc": "查询文档，支持完整引用追溯",
  "chat.placeholder": "输入关于文档的问题...",
  "chat.streaming": "检索并生成中...",
  "chat.stop": "停止",
  "chat.you": "你",
  "chat.agent": "Agent",
  "chat.error": "请求失败，请检查后端服务是否正常运行。",
  "chat.stopped": "⏹ *已停止生成*",
  "chat.quotaPlaceholder": "今日提问次数已用完",

  // Daily question quota
  "quota.remaining": "今日剩余",
  "quota.unit": "次",
  "quota.exhausted": "今日提问次数已用完，明日 00:00 重置",

  // Preset questions
  "preset.1": "《道德经》中“道可道，非常道”应该如何理解？",
  "preset.2": "《道德经》所说的“无为而治”是什么意思？",

  // Citation
  "citation.badge": "已验证来源",
  "citation.id": "ID:",
  "citation.range": "范围:",
  "citation.chars": "字符数:",
  "citation.page": "第 {n} 页",
  "citation.expand": "展开",
  "citation.collapse": "收起",
  "citation.unknownDoc": "未知文档",
  "citation.openDocument": "预览文档",

  // Document browser
  "documentBrowser.eyebrow": "Knowledge Base",
  "documentBrowser.title": "文档库",
  "documentBrowser.close": "关闭",
  "documentBrowser.documents": "文档",
  "documentBrowser.search": "搜索文档名称...",
  "documentBrowser.loading": "正在加载文档列表...",
  "documentBrowser.loadError": "文档列表加载失败",
  "documentBrowser.empty": "没有匹配的文档",
  "documentBrowser.selectDoc": "从左侧选择文档以预览原始文件",
  "documentBrowser.noSelection": "选择一个文档",
  "documentBrowser.missingSource": "该文档缺少原始文件信息，请重新运行 npm run prepare-rag",
  "documentBrowser.previewError": "原始文件预览失败",
  "documentBrowser.previewLoading": "正在加载预览...",
  "documentBrowser.unsupported": "浏览器无法直接预览此格式，请打开原文件",
  "documentBrowser.openOriginal": "打开原文件",
  "documentBrowser.download": "下载",
  "documentBrowser.pages": "页",
  "documentBrowser.truncated": "文件较大，仅显示前 20 万字符",

  // Aria labels (button hover/screen-reader)
  "aria.refreshStats": "刷新统计",
  "aria.clearConversation": "清空会话",
  "aria.copyContent": "复制内容",
  "aria.quota": "今日剩余提问次数",

  // Language toggle
  "lang.switch": "English",

  // ─── Floating bottom-right action badges ─────────────────────────────
  "floatingLink.deploy": "一键部署",
  "floatingLink.github": "GitHub",
} as const;

export default zh;
