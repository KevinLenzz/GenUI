<script lang="ts">
  import type { BaseComponentProps } from "@json-render/svelte";
  let { props }: BaseComponentProps<{ text: string }> = $props();
</script>

<p class="genui-text-block px-2 pb-4 text-lg leading-loose whitespace-pre-wrap break-words">{props.text}</p>
