<script lang="ts">
  import { useSvelteFlow } from "@xyflow/svelte";

  let { fitKey }: { fitKey: number } = $props();
  const flow = useSvelteFlow();

  $effect(() => {
    if (fitKey > 0) {
      const timer = setTimeout(() => {
        void flow.fitView({ padding: 0.18 });
      }, 60);
      return () => clearTimeout(timer);
    }
  });
</script>
