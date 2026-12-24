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
              window.addEventListener('message', this.onMessage = (event) => {
                if (event.source !== iframe.contentWindow) return;
                this.time = event.data.time;
                events.onStateChange({ target: this, data: event.data.state });
              });
              iframe.dataset.apiReady = 'true';
            }
            getCurrentTime() { return this.time; }
            getDuration() { return 100; }
            destroy() { window.removeEventListener('message', this.onMessage); }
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
  await player.getByRole('button', { name: 'Wiedergabe' }).click();
  await expect(
    page.getByRole('button', { name: 'Nächste Episode' }),
  ).toBeVisible();
  const watchTime = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem('watchTimes') || '{}')[16],
    );
  expect(await watchTime()).toEqual({ watchTime: 61, duration: 100 });

  await player.getByRole('button', { name: 'Ende' }).click();
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();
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
