<script lang="ts">
  import MarkdownIt from "markdown-it";

  let { content, repoName }: { content: string; repoName: string } = $props();

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks: true,
  });

  let rendered = $derived(md.render(content));
</script>

<div class="p-4 prose prose-invert max-w-none text-sm">
  <div class="text-xs text-gray-500 mb-2">{repoName}/README.md</div>
  <div class="markdown-body">{@html rendered}</div>
</div>

<style>
  :global(.markdown-body h1) { font-size: 1.5rem; font-weight: 700; margin: 1rem 0 0.5rem; color: var(--readme-heading); border-bottom: 1px solid var(--readme-hr); padding-bottom: 0.3rem; }
  :global(.markdown-body h2) { font-size: 1.25rem; font-weight: 600; margin: 1rem 0 0.5rem; color: var(--readme-heading); border-bottom: 1px solid var(--readme-hr); padding-bottom: 0.2rem; }
  :global(.markdown-body h3) { font-size: 1.1rem; font-weight: 600; margin: 0.8rem 0 0.4rem; color: var(--readme-heading); }
  :global(.markdown-body p) { margin: 0.5rem 0; line-height: 1.6; color: var(--readme-text); }
  :global(.markdown-body a) { color: var(--readme-link); text-decoration: none; }
  :global(.markdown-body a:hover) { text-decoration: underline; }
  :global(.markdown-body code) { background: var(--readme-code-bg); padding: 0.15em 0.3em; border-radius: 3px; font-size: 0.85em; color: var(--readme-heading); }
  :global(.markdown-body pre) { background: var(--readme-pre-bg); padding: 1rem; border-radius: 6px; overflow-x: auto; margin: 0.8rem 0; border: 1px solid var(--readme-pre-border); }
  :global(.markdown-body pre code) { background: none; padding: 0; font-size: 0.8rem; }
  :global(.markdown-body ul), :global(.markdown-body ol) { padding-left: 1.5rem; margin: 0.5rem 0; color: var(--readme-text); }
  :global(.markdown-body li) { margin: 0.2rem 0; }
  :global(.markdown-body blockquote) { border-left: 3px solid var(--readme-hr); padding-left: 1rem; color: var(--readme-blockquote); margin: 0.5rem 0; }
  :global(.markdown-body img) { max-width: 100%; border-radius: 4px; margin: 0.5rem 0; }
  :global(.markdown-body table) { border-collapse: collapse; width: 100%; margin: 0.8rem 0; }
  :global(.markdown-body th), :global(.markdown-body td) { border: 1px solid var(--readme-table-border); padding: 0.4rem 0.6rem; text-align: left; }
  :global(.markdown-body th) { background: var(--readme-table-header); color: var(--readme-heading); font-weight: 600; }
  :global(.markdown-body hr) { border-color: var(--readme-hr); margin: 1rem 0; }
</style>
