import { expect, type Page } from '@playwright/test';

declare global {
  interface Window {
    finishTestVideo?: () => void;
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
          constructor(
            iframe: HTMLIFrameElement,
            {
              events,
            }: {
              events: {
                onStateChange: (event: {
                  target: unknown;
                  data: number;
                }) => void;
              };
            },
          ) {
            window.finishTestVideo = () =>
              events.onStateChange({ target: this, data: 0 });
            iframe.dataset.testVideoReady = 'true';
          }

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
  await page.evaluate(() => window.finishTestVideo?.());
}
