export type YouTubePlayer = {
  getCurrentTime(): number;
  getDuration(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  destroy(): void;
};

type YouTubeApi = {
  Player: new (
    iframe: HTMLIFrameElement,
    options: {
      events: {
        onReady: (event: { target: YouTubePlayer }) => void;
        onStateChange: (event: { target: YouTubePlayer; data: number }) => void;
      };
    },
  ) => YouTubePlayer;
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
};

const youtubeWindow = window as Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

let apiPromise: Promise<YouTubeApi> | undefined;

export function loadYouTubeApi() {
  if (youtubeWindow.YT?.Player) return Promise.resolve(youtubeWindow.YT);

  apiPromise ??= new Promise<YouTubeApi>((resolve, reject) => {
    const previousCallback = youtubeWindow.onYouTubeIframeAPIReady;
    const script = document.createElement('script');
    youtubeWindow.onYouTubeIframeAPIReady = () => {
      youtubeWindow.onYouTubeIframeAPIReady = previousCallback;
      if (youtubeWindow.YT?.Player) resolve(youtubeWindow.YT);
      else reject(new Error('YouTube player API unavailable'));
      previousCallback?.();
    };
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      youtubeWindow.onYouTubeIframeAPIReady = previousCallback;
      script.remove();
      reject(new Error('YouTube player API failed to load'));
    };
    document.head.append(script);
  }).catch((error) => {
    apiPromise = undefined;
    throw error;
  });

  return apiPromise;
}
