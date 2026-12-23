<script lang="ts">
  import { Button } from "$lib/components/ui/button";
  import { Card } from "$lib/components/ui/card";

  let {
    open = false,
    onCancel,
    onConfirm,
  }: {
    open?: boolean;
    onCancel: () => void;
    onConfirm: () => void;
  } = $props();

  function onKeyDown(event: KeyboardEvent) {
    if (open && event.key === "Escape") onCancel();
  }
</script>

<svelte:window onkeydown={onKeyDown} />

{#if open}
  <div
    class="fixed inset-0 z-[2147483645] flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]"
    role="presentation"
    data-page-agent-ignore="true"
    data-browser-use-ignore="true"
  >
    <Card
      role="dialog"
      aria-modal="true"
      aria-labelledby="vision-dialog-title"
      aria-describedby="vision-dialog-desc"
      class="w-full max-w-md gap-3 rounded-xl p-4 text-sm shadow-[0_18px_48px_color-mix(in_srgb,var(--foreground)_22%,transparent)] ring-1 ring-border [--card-spacing:--spacing(4)]"
    >
      <h2 id="vision-dialog-title" class="text-base font-semibold text-card-foreground">开启视觉捕获</h2>
      <p id="vision-dialog-desc" class="leading-relaxed text-muted-foreground">
        过几秒浏览器会出现提示“要允许获取电脑屏幕吗？”，点击“允许”来允许使用本功能，不小心点击“阻止”后重新点击“开启视觉”按钮若不再提示则请刷新页面
      </p>
      <div class="flex justify-end gap-2">
        <Button variant="outline" class="bg-background" onclick={onCancel}>取消</Button>
        <Button onclick={onConfirm}>我知道了，继续</Button>
      </div>
    </Card>
  </div>
{/if}
