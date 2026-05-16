<script lang="ts">
  import Chart from "chart.js/auto";
  import { onMount } from "svelte";

  let { config, options = {} }: { config: any; options?: Record<string, any> } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let chart: Chart | undefined = $state();

  function buildConfig(): any {
    const isDark = document.documentElement.classList.contains("dark");
    return {
      ...config,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...config.options,
        ...options,
        plugins: {
          legend: {
            labels: {
              color: isDark ? "#D1D5DB" : "#4B5563",
            },
          },
          tooltip: {
            enabled: true,
          },
          ...config.options?.plugins,
          ...options.plugins,
        },
        scales: config.options?.scales
          ? {
              ...config.options.scales,
              x: {
                ticks: { color: isDark ? "#9CA3AF" : "#6B7280" },
                grid: { color: isDark ? "#374151" : "#E5E7EB" },
                ...config.options.scales.x,
              },
              y: {
                ticks: { color: isDark ? "#9CA3AF" : "#6B7280" },
                grid: { color: isDark ? "#374151" : "#E5E7EB" },
                ...config.options.scales.y,
              },
            }
          : undefined,
      },
    };
  }

  function initChart() {
    if (!canvas) return;
    destroyChart();
    chart = new Chart(canvas, buildConfig());
  }

  function destroyChart() {
    if (chart) {
      chart.destroy();
      chart = undefined;
    }
  }

  function updateChart() {
    if (!chart) {
      initChart();
      return;
    }
    const isDark = document.documentElement.classList.contains("dark");
    const color = isDark ? "#D1D5DB" : "#4B5563";
    chart.options.plugins!.legend!.labels!.color = color as any;
    chart.data = config.data;
    chart.update();
  }

  onMount(() => {
    initChart();

    const observer = new MutationObserver(() => {
      if (document.documentElement.classList.contains("dark")) {
        updateChart();
      }
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      observer.disconnect();
      destroyChart();
    };
  });
</script>

<div class="w-full h-full">
  <canvas bind:this={canvas} />
</div>
