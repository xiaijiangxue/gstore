<script lang="ts">
  import ChartWrapper from "./ChartWrapper.svelte";

  let { labels = [], values = [], options = {}, fill = true }: {
    labels?: string[];
    values?: number[];
    options?: Record<string, any>;
    fill?: boolean;
  } = $props();

  let colors = $derived.by(() => {
    const isDark = document.documentElement.classList.contains("dark");
    const border = isDark ? "#60A5FA" : "#3B82F6";
    const bg = isDark ? "rgba(96, 165, 250, 0.1)" : "rgba(59, 130, 246, 0.1)";
    return { border, bg };
  });

  let config = $derived({
    type: "line" as const,
    data: {
      labels,
      datasets: [{
        label: "",
        data: values,
        borderColor: colors.border,
        backgroundColor: colors.bg,
        fill,
        tension: 0.3,
        pointRadius: 3,
        pointHoverRadius: 5,
        borderWidth: 2,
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
