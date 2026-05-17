<script lang="ts">
  import MarkdownIt from "markdown-it";
  import markdownItGithubAlerts from "markdown-it-github-alerts";
  import { createHighlighter, createJavaScriptRegexEngine } from "shiki";

  let highlighter: Awaited<ReturnType<typeof createHighlighter>> | null = null;

  createHighlighter({
    langs: [
      "js", "ts", "python", "rust", "go", "java", "c", "cpp",
      "ruby", "php", "shell", "yaml", "json", "markdown", "html",
      "css", "sql", "bash", "typescript", "javascript",
    ],
    themes: ["github-dark", "github-light"],
    engine: createJavaScriptRegexEngine(),
  }).then((h) => {
    highlighter = h;
  });

  let { content, repoName }: { content: string; repoName: string } = $props();

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks: true,
    highlight: (code: string, lang: string) => {
      if (highlighter && lang) {
        try {
          return highlighter.codeToHtml(code, {
            lang,
            theme: document.documentElement.classList.contains("dark")
              ? "github-dark"
              : "github-light",
          });
        } catch { /* lang not loaded, fall through */ }
      }
      const escaped = code
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      return `<pre class="shiki"><code>${escaped}</code></pre>`;
    },
  }).use(markdownItGithubAlerts);

  let rendered = $derived(md.render(content));
</script>

<div class="readme-container">
  <div class="text-xs text-gray-500 mb-2">{repoName}/README.md</div>
  <div class="markdown-body">{@html rendered}</div>
</div>

<style>
  .readme-container {
    padding: 1rem;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
    overflow-x: hidden;
  }
  :global(.markdown-body) {
    display: block;
    overflow-wrap: break-word;
    word-break: break-word;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    overflow-x: hidden;
    box-sizing: border-box;
    white-space: normal;
  }
  :global(.markdown-body *) {
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
    white-space: normal;
  }
  :global(.markdown-body a),
  :global(.markdown-body code),
  :global(.markdown-body li),
  :global(.markdown-body p),
  :global(.markdown-body th),
  :global(.markdown-body td) {
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  :global(.markdown-body h1) { font-size: 1.5rem; font-weight: 700; margin: 1rem 0 0.5rem; color: var(--readme-heading); border-bottom: 1px solid var(--readme-hr); padding-bottom: 0.3rem; }
  :global(.markdown-body h2) { font-size: 1.25rem; font-weight: 600; margin: 1rem 0 0.5rem; color: var(--readme-heading); border-bottom: 1px solid var(--readme-hr); padding-bottom: 0.2rem; }
  :global(.markdown-body h3) { font-size: 1.1rem; font-weight: 600; margin: 0.8rem 0 0.4rem; color: var(--readme-heading); }
  :global(.markdown-body p) { margin: 0.5rem 0; line-height: 1.6; color: var(--readme-text); }
  :global(.markdown-body a) { color: var(--readme-link); text-decoration: none; }
  :global(.markdown-body a:hover) { text-decoration: underline; }
  :global(.markdown-body code) { background: var(--readme-code-bg); padding: 0.15em 0.3em; border-radius: 3px; font-size: 0.85em; color: var(--readme-heading); }
  :global(.markdown-body pre) { background: var(--readme-pre-bg); padding: 1rem; border-radius: 6px; overflow-x: auto; margin: 0.8rem 0; border: 1px solid var(--readme-pre-border); max-width: 100%; white-space: pre; }
  :global(.markdown-body pre code) { background: none; padding: 0; font-size: 0.8rem; }
  :global(.markdown-body ul), :global(.markdown-body ol) { padding-left: 1.5rem; margin: 0.5rem 0; color: var(--readme-text); }
  :global(.markdown-body li) { margin: 0.2rem 0; }
  :global(.markdown-body blockquote) { border-left: 3px solid var(--readme-hr); padding-left: 1rem; color: var(--readme-blockquote); margin: 0.5rem 0; }
  :global(.markdown-body table) { border-collapse: collapse; width: 100%; margin: 0.8rem 0; table-layout: fixed; display: block; overflow-x: auto; }
  :global(.markdown-body td) { overflow: hidden; }
  :global(.markdown-body table picture), :global(.markdown-body table img) { max-width: 100%; height: auto; }
  :global(.markdown-body picture) { display: inline-block; max-width: 100%; line-height: 0; vertical-align: middle; }
  :global(.markdown-body picture img) { max-width: 100%; height: auto; }
  :global(.markdown-body img) { display: inline-block; vertical-align: middle; float: none !important; clear: none !important; max-width: 100% !important; height: auto; border-radius: 4px; margin: 0.2rem 0.25rem 0.2rem 0; }
  :global(.markdown-body p > img:only-child),
  :global(.markdown-body p > a:only-child > img) {
    display: block;
    margin: 0.5rem 0;
  }
  :global(.markdown-body svg) { display: inline-block; vertical-align: middle; max-width: 100% !important; height: auto; }
  :global(.markdown-body svg[width]) { max-width: 100% !important; width: auto !important; height: auto; }
  :global(.markdown-body th), :global(.markdown-body td) { border: 1px solid var(--readme-table-border); padding: 0.4rem 0.6rem; text-align: left; }
  :global(.markdown-body th) { background: var(--readme-table-header); color: var(--readme-heading); font-weight: 600; }
  :global(.markdown-body hr) { border-color: var(--readme-hr); margin: 1rem 0; }

  /* Shiki code highlighting overrides */
  :global(.shiki) { background: transparent !important; }
  :global(.markdown-body .markdown-alert) { border-left: 4px solid var(--readme-link); padding: 0.5rem 1rem; margin: 0.8rem 0; background: var(--readme-pre-bg); border-radius: 6px; }
  :global(.markdown-body .markdown-alert-title) { font-weight: 600; margin-bottom: 0.25rem; }
  :global(.markdown-body .markdown-alert h1), :global(.markdown-body .markdown-alert h2), :global(.markdown-body .markdown-alert h3), :global(.markdown-body .markdown-alert h4) { margin-top: 0; }
  :global(.shiki span) { font-style: normal !important; }
</style>
