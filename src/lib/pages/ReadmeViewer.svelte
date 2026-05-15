<script lang="ts">
  import MarkdownIt from "markdown-it";

  let { content, repoName }: { content: string; repoName: string } = $props();

  const md = new MarkdownIt({
    html: false,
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
  :global(.markdown-body h1) { font-size: 1.5rem; font-weight: 700; margin: 1rem 0 0.5rem; color: #e5e7eb; border-bottom: 1px solid #374151; padding-bottom: 0.3rem; }
  :global(.markdown-body h2) { font-size: 1.25rem; font-weight: 600; margin: 1rem 0 0.5rem; color: #e5e7eb; border-bottom: 1px solid #374151; padding-bottom: 0.2rem; }
  :global(.markdown-body h3) { font-size: 1.1rem; font-weight: 600; margin: 0.8rem 0 0.4rem; color: #d1d5db; }
  :global(.markdown-body p) { margin: 0.5rem 0; line-height: 1.6; color: #d1d5db; }
  :global(.markdown-body a) { color: #60a5fa; text-decoration: none; }
  :global(.markdown-body a:hover) { text-decoration: underline; }
  :global(.markdown-body code) { background: #1f2937; padding: 0.15em 0.3em; border-radius: 3px; font-size: 0.85em; color: #e5e7eb; }
  :global(.markdown-body pre) { background: #111827; padding: 1rem; border-radius: 6px; overflow-x: auto; margin: 0.8rem 0; border: 1px solid #374151; }
  :global(.markdown-body pre code) { background: none; padding: 0; font-size: 0.8rem; }
  :global(.markdown-body ul), :global(.markdown-body ol) { padding-left: 1.5rem; margin: 0.5rem 0; color: #d1d5db; }
  :global(.markdown-body li) { margin: 0.2rem 0; }
  :global(.markdown-body blockquote) { border-left: 3px solid #4b5563; padding-left: 1rem; color: #9ca3af; margin: 0.5rem 0; }
  :global(.markdown-body img) { max-width: 100%; border-radius: 4px; margin: 0.5rem 0; }
  :global(.markdown-body table) { border-collapse: collapse; width: 100%; margin: 0.8rem 0; }
  :global(.markdown-body th), :global(.markdown-body td) { border: 1px solid #374151; padding: 0.4rem 0.6rem; text-align: left; }
  :global(.markdown-body th) { background: #1f2937; color: #e5e7eb; font-weight: 600; }
  :global(.markdown-body hr) { border-color: #374151; margin: 1rem 0; }
</style>
