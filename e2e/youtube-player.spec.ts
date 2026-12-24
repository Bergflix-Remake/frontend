import { expect, test } from '@playwright/test';

const videoId = 'captionTest';
const documentId = 'captionstestdocument0001';
const watchUrl = `/watch/${documentId}`;
const iframeUrl = `https://www.youtube-nocookie.com/embed/${videoId}`;

test.beforeEach(async ({ page }) => {
  await page.route(`**/api/videos/${documentId}?*`, (route) =>
    route.fulfill({
      json: {
        data: {
          id: 16,
          documentId,
          title: 'Untertitel-Test',
          youtube_url: `https://youtu.be/${videoId}`,
          outro_start: 60,
        },
      },
    }),
  );
});

test('uses the German YouTube controls and continues from the saved time', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'watchTimes',
      JSON.stringify({ 16: { watchTime: 42.8 } }),
    );
  });
  await page.route('https://www.youtube.com/iframe_api', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
        window.YT = {
          PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 },
          Player: class {
            constructor(iframe, { events }) {
              this.iframe = iframe;
              this.time = Number(new URL(iframe.src).searchParams.get('start')) || 0;
              window.addEventListener('message', this.onMessage = (event) => {
                if (event.source !== iframe.contentWindow) return;
                this.time = event.data.time;
                if (typeof event.data.state === 'number') {
                  events.onStateChange({ target: this, data: event.data.state });
                }
              });
              iframe.dataset.apiReady = 'true';
              queueMicrotask(() => events.onReady({ target: this }));
            }
            getCurrentTime() { return this.time; }
            getDuration() { return 100; }
            destroy() {
              if (!this.iframe.isConnected) {
                throw new Error('The YouTube player is not attached to the DOM.');
              }
              document.documentElement.dataset.playerDestroyed = 'true';
              window.removeEventListener('message', this.onMessage);
            }
          },
        };
        window.onYouTubeIframeAPIReady();
      `,
    }),
  );
  await page.route(`${iframeUrl}?*`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `
        <button onclick="parent.postMessage({ state: 1, time: 61 }, '*')">Wiedergabe</button>
        <button aria-pressed="false" onclick="this.setAttribute('aria-pressed', 'true')">Untertitel</button>
        <button onclick="parent.postMessage({ time: 67 }, '*')">Fortschritt</button>
        <button onclick="parent.postMessage({ state: 2, time: 69 }, '*')">Pause</button>
        <button onclick="parent.postMessage({ state: 0 }, '*')">Ende</button>
      `,
    }),
  );

  await page.goto(watchUrl);
  const iframe = page.locator(`iframe[src^="${iframeUrl}"]`);
  await expect(iframe).toHaveAttribute('data-api-ready', 'true');
  const src = new URL((await iframe.getAttribute('src'))!);
  expect(src.origin + src.pathname).toBe(iframeUrl);
  expect(src.searchParams.get('controls')).toBe('1');
  expect(src.searchParams.get('hl')).toBe('de');
  expect(src.searchParams.get('start')).toBe('42');
  expect(src.searchParams.get('enablejsapi')).toBe('1');

  const player = iframe.contentFrame();
  const captions = player.getByRole('button', { name: 'Untertitel' });
  await captions.click();
  await expect(captions).toHaveAttribute('aria-pressed', 'true');
  await player.getByRole('button', { name: 'Wiedergabe' }).click();
  await expect(
    page.getByRole('button', { name: 'Abspann überspringen' }),
  ).toBeVisible();
  const watchTime = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem('watchTimes') || '{}')[16],
    );
  expect(await watchTime()).toEqual({ watchTime: 61, duration: 100 });
  await player.getByRole('button', { name: 'Fortschritt' }).click();
  await expect.poll(watchTime).toEqual({ watchTime: 67, duration: 100 });
  await player.getByRole('button', { name: 'Pause' }).click();
  await expect.poll(watchTime).toEqual({ watchTime: 69, duration: 100 });

  await player.getByRole('button', { name: 'Ende' }).click();
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute(
    'data-player-destroyed',
    'true',
  );
  expect(await watchTime()).toBeUndefined();
});

test('keeps native controls without caption tracks or the tracking API', async ({
  page,
}) => {
  await page.route('https://www.youtube.com/iframe_api', (route) =>
    route.abort(),
  );
  await page.route(`${iframeUrl}?*`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `
        <button onclick="this.textContent = 'Pause'">Wiedergabe</button>
        <button disabled>Es sind keine Untertitel für dieses Video vorhanden</button>
      `,
    }),
  );

  await page.goto(watchUrl);
  const iframe = page.locator(`iframe[src^="${iframeUrl}"]`);
  const player = iframe.contentFrame();
  await player.getByRole('button', { name: 'Wiedergabe' }).click();
  await expect(player.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(
    player.getByRole('button', { name: /Untertitel/ }),
  ).toBeDisabled();
  await expect(page.getByRole('button', { name: /Untertitel/ })).toHaveCount(0);
});

test('does not attach a late YouTube player after navigating to Party', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/wo-partymode.mp4', (route) => route.abort());
  await page.route(`${iframeUrl}?*`, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'YouTube' }),
  );
  await page.route('https://www.youtube.com/iframe_api', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `document.documentElement.dataset.sdkLoaded = 'true';`,
    }),
  );

  await page.goto(watchUrl);
  const iframe = page.locator(`iframe[src^="${iframeUrl}"]`);
  const html = page.locator('html');
  await expect(iframe).toBeVisible();
  await expect(html).toHaveAttribute('data-sdk-loaded', 'true');
  await page.getByRole('link', { name: 'Party', exact: true }).click();
  await expect(page.locator('.plyr--html5')).toBeVisible();
  await expect(iframe).toHaveCount(0);

  await page.evaluate(async () => {
    const sdk = {
      YT: {
        Player: class {
          constructor() {
            document.documentElement.dataset.latePlayer = 'true';
          }
        },
      },
    };
    Object.assign(window, sdk);
    Reflect.get(window, 'onYouTubeIframeAPIReady')();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
  });
  expect(await html.getAttribute('data-late-player')).toBeNull();
  expect(errors).toEqual([]);
});
