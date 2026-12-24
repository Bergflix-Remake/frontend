import { expect, type Page } from '@playwright/test';

declare global {
  interface Window {
    testVideo: {
      playAt(seconds: number): void;
      pauseAt(seconds: number): void;
      finish(): void;
      seeks: number[];
    };
  }
}

export async function mockYouTube(page: Page) {
  await page.route('https://www.youtube-nocookie.com/embed/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: 'YouTube fixture' }),
  );
  await page.addInitScript(() => {
    Object.assign(window, {
      YT: {
        PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 },
        Player: class {
          time: number;
          state = 2;
          seeks: number[] = [];

          constructor(
            iframe: HTMLIFrameElement,
            {
              events,
            }: {
              events: {
                onReady: (event: { target: unknown }) => void;
                onStateChange: (event: {
                  target: unknown;
                  data: number;
                }) => void;
              };
            },
          ) {
            this.time =
              Number(new URL(iframe.src).searchParams.get('start')) || 0;
            const update = (time: number, state: number) => {
              this.time = time;
              this.state = state;
              events.onStateChange({ target: this, data: state });
            };
            this.seekTo = (time) => {
              this.seeks.push(time);
              setTimeout(() => update(time, this.state), 0);
            };
            window.testVideo = {
              playAt: (time) => update(time, 1),
              pauseAt: (time) => update(time, 2),
              finish: () => update(120, 0),
              seeks: this.seeks,
            };
            iframe.dataset.testVideoReady = 'true';
            queueMicrotask(() => events.onReady({ target: this }));
          }

          seekTo: (time: number) => void;
          getCurrentTime = () => this.time;
          getDuration = () => 120;
          destroy = () => {};
        },
      },
    });
  });
}

export const youtubeFrame = (page: Page) =>
  page.locator('iframe[title="YouTube-Videoplayer"]');

export async function finishVideo(page: Page) {
  await expect(youtubeFrame(page)).toHaveAttribute(
    'data-test-video-ready',
    'true',
  );
  await page.evaluate(() => window.testVideo.finish());
}
