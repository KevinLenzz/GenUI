import { m } from "$lib/paraglide/messages.js";

export type ScreenFrame = {
  data: string;
  mimeType: string;
  width: number;
  height: number;
};

class ScreenCapture {
  active = $state(false);
  error = $state<string | null>(null);

  #stream: MediaStream | null = null;
  #video: HTMLVideoElement | null = null;

  async start() {
    this.error = null;
    if (this.active) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
      throw new Error(m.vision_not_supported());
    }

    const constraints = {
      video: {
        displaySurface: "browser",
        preferCurrentTab: true,
      } as MediaTrackConstraints,
      audio: false,
    };
    const stream = await navigator.mediaDevices.getDisplayMedia(constraints);

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;";
    video.srcObject = stream;
    document.body.appendChild(video);

    try {
      await video.play();
      if (!video.videoWidth) {
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          video.addEventListener("loadedmetadata", done, { once: true });
          setTimeout(done, 1500);
        });
      }
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      video.remove();
      throw error;
    }

    this.#stream = stream;
    this.#video = video;
    this.active = true;
    const [track] = stream.getVideoTracks();
    track?.addEventListener("ended", () => this.stop(), { once: true });
  }

  stop() {
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#stream = null;
    if (this.#video) {
      this.#video.srcObject = null;
      this.#video.remove();
      this.#video = null;
    }
    this.active = false;
  }

  async capture(maxWidth = 1280, quality = 0.72): Promise<ScreenFrame | null> {
    const video = this.#video;
    if (!this.active || !video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const comma = dataUrl.indexOf(",");
    if (comma < 0) return null;
    return { data: dataUrl.slice(comma + 1), mimeType: "image/jpeg", width, height };
  }
}

export const screenCapture = new ScreenCapture();
