import { expect, test, type Page } from '@playwright/test';

test.use({ actionTimeout: 10_000 });

const series = {
  id: 1,
  documentId: 'test-series',
  title: 'Testserie',
  videos: [
    { id: 10, documentId: 'test-video', episode: 1, title: 'Erste Folge' },
    { id: 11, documentId: 'next-video', episode: 2, title: 'Zweite Folge' },
  ],
};

const preference = 'Intro und Abspann automatisch überspringen';
const intro = 'Intro überspringen';
const outro = 'Abspann überspringen';

declare global {
  interface Window {
    testVideo: {
      playAt(seconds: number): void;
      finish(): void;
      seeks: number[];
    };
  }
}

test.beforeEach(async ({ page }) => {
  // Run the real Vue/Plyr integration with a deterministic YouTube API and no media.
  await page.addInitScript(() => {
    Object.assign(window, {
      YT: {
        Player: class {
          time = 0;
          state = 2;
          seeks: number[] = [];

          constructor(
            element: HTMLElement,
            options: {
              events: {
                onReady: (event: { target: unknown }) => void;
                onStateChange: (event: {
                  target: unknown;
                  data: number;
                }) => void;
              };
            },
          ) {
            const iframe = document.createElement('iframe');
            iframe.id = element.id;
            element.replaceWith(iframe);
            const seek = (time: number, state: number) => {
              this.time = time;
              this.state = state;
              options.events.onStateChange({ target: this, data: state });
            };
            this.seekTo = (time) => {
              this.seeks.push(time);
              // YouTube acknowledges a seek asynchronously.
              setTimeout(() => seek(time, this.state), 0);
            };
            this.playVideo = () => seek(this.time, 1);
            this.pauseVideo = () => seek(this.time, 2);
            window.testVideo = {
              playAt: (time) => seek(time, 1),
              finish: () => seek(120, 0),
              seeks: this.seeks,
            };
            setTimeout(() => options.events.onReady({ target: this }), 0);
          }

          seekTo: (time: number) => void;
          playVideo: () => void;
          pauseVideo: () => void;
          getCurrentTime = () => this.time;
          getDuration = () => 120;
          getAvailablePlaybackRates = () => [1];
          getPlaybackRate = () => 1;
          getVideoLoadedFraction = () => 1;
          mute = () => {};
          unMute = () => {};
          setVolume = () => {};
          setPlaybackRate = () => {};
          stopVideo = () => {};
          destroy = () => {};
        },
      },
    });
  });
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const match = url.pathname.match(/^\/api\/videos\/([^/]+)$/);
    if (match) {
      const documentId = match[1];
      const isSeries = ['test-video', 'next-video'].includes(documentId);
      const isNext = documentId === 'next-video';
      const timings = {
        'test-video': { intro_start: 4, intro_end: 12, outro_start: 100 },
        'bad-timings': { intro_start: 0, intro_end: 125, outro_start: -2 },
        'early-intro': { intro_start: 0, intro_end: 12 },
        legacy: { outro_start: 105 },
      };
      return route.fulfill({
        json: {
          data: {
            id: isNext ? 11 : 10,
            documentId,
            title: isNext ? 'Zweite Folge' : 'Testvideo',
            // Same embed on both series documents to exercise player remounting.
            youtube_url: 'https://youtu.be/skipfixture',
            ...(isSeries && { series, episode: isNext ? 2 : 1 }),
            ...timings[documentId as keyof typeof timings],
          },
        },
      });
    }
    if (/^\/api\//.test(url.pathname)) {
      return route.fulfill({ json: { data: [], meta: {} } });
    }
    if (url.hostname === 'noembed.com') {
      return route.fulfill({
        json: { title: 'Testvideo', width: 1280, height: 720 },
      });
    }
    if (url.pathname.endsWith('/plyr.svg')) {
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      });
    }
    if (
      route.request().isNavigationRequest() ||
      url.origin === new URL(page.url()).origin
    ) {
      return route.continue();
    }
    return route.abort();
  });
});

async function openVideo(page: Page, path = 'test-video') {
  await page.goto(`/watch/${path}`);
  await expect(page.locator('.plyr__control--overlaid')).toBeVisible();
}

test('offers manual skipping by default and continues to the next episode', async ({
  page,
}) => {
  await openVideo(page);
  await expect(
    page.getByRole('checkbox', { name: preference }),
  ).not.toBeChecked();
  await expect(page.getByRole('button', { name: intro })).toHaveCount(0);
  await page.locator('.plyr__control--overlaid').click();
  await page.evaluate(() => window.testVideo.playAt(5));
  const fullscreen = page.locator('button[data-plyr="fullscreen"]');
  await fullscreen.press('Enter');
  await expect(page.locator('.watch-player:fullscreen')).toBeVisible();
  await page.getByRole('button', { name: intro }).click();
  await expect
    .poll(() => page.evaluate(() => window.testVideo.seeks))
    .toEqual([12]);
  await expect(page.getByRole('button', { name: intro })).toHaveCount(0);
  await fullscreen.press('Enter');
  await expect(page.locator('.watch-player:fullscreen')).toHaveCount(0);
  await page.evaluate(() => window.testVideo.playAt(102));
  await page.getByRole('button', { name: outro }).click();
  await expect(page).toHaveURL(/\/watch\/next-video$/);
  await expect(page.locator('.plyr__control--overlaid')).toBeVisible();
  await expect(page.getByRole('button', { name: outro })).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.watchTimes || '{}')[10]),
    )
    .toBeUndefined();
});

test('persists opt-in and auto-skips during playback after reload', async ({
  page,
}) => {
  await openVideo(page);
  const checkbox = page.getByRole('checkbox', { name: preference });
  await checkbox.check();
  await page.reload();
  await expect(checkbox).toBeChecked();
  await page.locator('.plyr__control--overlaid').click();
  await page.evaluate(() => window.testVideo.playAt(6));
  await expect
    .poll(() => page.evaluate(() => window.testVideo.seeks))
    .toEqual([12]);
  await page.evaluate(() => window.testVideo.playAt(101));
  await expect(page).toHaveURL(/\/watch\/next-video$/);
  await checkbox.uncheck();
  await page.reload();
  await expect(checkbox).not.toBeChecked();
});

test('a saved position inside an intro is not skipped while paused', async ({
  page,
}) => {
  await openVideo(page, 'early-intro');
  await page.getByRole('checkbox', { name: preference }).check();
  await page.evaluate(() => {
    localStorage.watchTimes = JSON.stringify({ 10: { watchTime: 7 } });
  });
  await page.reload();
  await expect(page.getByRole('button', { name: intro })).toBeVisible();
  expect(await page.evaluate(() => window.testVideo.seeks)).toEqual([7]);
  await page.locator('.plyr__control--overlaid').click();
  await expect
    .poll(() => page.evaluate(() => window.testVideo.seeks))
    .toEqual([7, 12]);
});

test('bad timings leave playback alone and legacy outro still ends a movie', async ({
  page,
}) => {
  await openVideo(page, 'bad-timings');
  await page.getByRole('checkbox', { name: preference }).check();
  await page.locator('.plyr__control--overlaid').click();
  await page.evaluate(() => window.testVideo.playAt(108));
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.watchTimes || '{}')[10]?.watchTime,
      ),
    )
    .toBe(108);
  await expect(page.getByRole('button', { name: intro })).toHaveCount(0);
  await expect(page.getByRole('button', { name: outro })).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => window.testVideo.seeks))
    .toEqual([]);

  await openVideo(page, 'legacy');
  await page.getByRole('checkbox', { name: preference }).uncheck();
  await page.locator('.plyr__control--overlaid').click();
  await page.getByRole('button', { name: outro }).click();
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();
});

test('natural playback end clears saved progress without skip markers', async ({
  page,
}) => {
  await openVideo(page, 'unmarked');
  await page.locator('.plyr__control--overlaid').click();
  await page.evaluate(() => window.testVideo.playAt(40));
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.watchTimes || '{}')[10]?.watchTime,
      ),
    )
    .toBe(40);
  await page.evaluate(() => window.testVideo.finish());
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.watchTimes || '{}')[10]),
  ).toBeUndefined();
});
