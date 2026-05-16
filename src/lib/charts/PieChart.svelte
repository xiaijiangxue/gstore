<script lang="ts">
  import ChartWrapper from "./ChartWrapper.svelte";

  let { labels = [], values = [], colors = [], options = {} }: {
    labels?: string[];
    values?: number[];
    colors?: string[];
    options?: Record<string, any>;
  } = $props();

  let config = $derived({
    type: "doughnut" as const,
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: colors,
        borderWidth: 0,
      }],
    },
    options: {
      cutout: "60%",
      plugins: {
        legend: { position: "bottom" as const, labels: { boxWidth: 12, padding: 12 } },
      },
      ...options,
    },
  });
</script>

<ChartWrapper {config} />
