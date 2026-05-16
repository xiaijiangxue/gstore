<script lang="ts">
  import ChartWrapper from "./ChartWrapper.svelte";

  let { labels = [], values = [], options = {} }: {
    labels?: string[];
    values?: number[];
    options?: Record<string, any>;
  } = $props();

  let colors = $derived.by(() => {
    const isDark = document.documentElement.classList.contains("dark");
    const base = isDark ? "#60A5FA" : "#3B82F6";
    const bg = isDark ? "rgba(96, 165, 250, 0.2)" : "rgba(59, 130, 246, 0.2)";
    return { base, bg };
  });

  let config = $derived({
    type: "bar" as const,
    data: {
      labels,
      datasets: [{
        label: "",
        data: values,
        backgroundColor: colors.bg,
        borderColor: colors.base,
        borderWidth: 1,
        borderRadius: 4,
      }],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: { display: true } },
      },
      ...options,
    },
  });
</script>

<ChartWrapper {config} />
