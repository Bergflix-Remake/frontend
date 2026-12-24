import { expect, test, type Page } from '@playwright/test';
import { finishVideo, mockYouTube, youtubeFrame } from './fixtures/youtube';

const first = {
  id: 10,
  documentId: 'test-video',
  season: 1,
  episode: 1,
  title: 'Erste Folge',
};
const next = {
  id: 11,
  documentId: 'next-video',
  season: 1,
  episode: 2,
  title: 'Zweite Folge',
};
const series = {
  id: 1,
  documentId: 'test-series',
  title: 'Testserie',
  videos: [
    { ...next, id: 21, documentId: 'other-season', season: 2 },
    first,
    next,
  ],
};

const preference = 'Intro und Abspann automatisch überspringen';
const intro = 'Intro überspringen';
const outro = 'Abspann überspringen';

test.beforeEach(async ({ page }) => {
  await mockYouTube(page);
  await page.route('**/api/videos/**', (route) => {
    const documentId = new URL(route.request().url()).pathname
      .split('/')
      .pop()!;
    const entry = series.videos.find(
      (video) => video.documentId === documentId,
    );
    const timings = {
      'test-video': { intro_start: 4, intro_end: 12, outro_start: 100 },
      'bad-timings': { intro_start: 0, intro_end: 125, outro_start: -2 },
      'early-intro': { intro_start: 0, intro_end: 12 },
      overlapping: { intro_start: 0, intro_end: 115, outro_start: 105 },
      legacy: { outro_start: 105 },
      unmarked: { intro_start: null, intro_end: null, outro_start: null },
    };
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: {
        data: {
          id: 10,
          title: 'Testvideo',
          documentId,
          // Both episodes use the same embed, but each must get its own player.
          youtube_url: 'https://youtu.be/skipfixture',
          ...(entry && { ...entry, series }),
          ...timings[documentId as keyof typeof timings],
        },
      },
    });
  });
});

async function openVideo(page: Page, path = 'test-video') {
  await page.goto(`/watch/${path}`);
  await expect(youtubeFrame(page)).toHaveAttribute(
    'data-test-video-ready',
    'true',
  );
}

const seeks = (page: Page) => page.evaluate(() => window.testVideo.seeks);
const progress = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.watchTimes || '{}')[10]);

test('offers manual skipping below the iframe and continues within the playing season', async ({
  page,
}) => {
  await openVideo(page);
  await expect(
    page.getByRole('checkbox', { name: preference }),
  ).not.toBeChecked();
  const introButton = page.getByRole('button', { name: intro });
  await expect(introButton).toHaveCount(0);
  await page.evaluate(() => window.testVideo.playAt(5));
  await expect(introButton).toBeVisible();
  await introButton.scrollIntoViewIfNeeded();
  const iframeBounds = (await youtubeFrame(page).boundingBox())!;
  const buttonBounds = (await introButton.boundingBox())!;
  expect(buttonBounds.y).toBeGreaterThanOrEqual(
    iframeBounds.y + iframeBounds.height,
  );
  await introButton.click();
  await expect.poll(() => seeks(page)).toEqual([12]);
  await expect(introButton).toHaveCount(0);

  const season = page.getByRole('combobox', { name: 'Staffel', exact: true });
  await season.selectOption({ label: 'Staffel 2' });
  await page.evaluate(() => window.testVideo.playAt(102));
  await page.getByRole('button', { name: outro }).click();
  await expect(page).toHaveURL(/\/watch\/next-video$/);
  await expect(season.locator('option:checked')).toHaveText('Staffel 1');
  await expect(youtubeFrame(page)).toHaveAttribute(
    'data-test-video-ready',
    'true',
  );
  await expect(page.getByRole('button', { name: outro })).toHaveCount(0);
  expect(await seeks(page)).toEqual([]);
  expect(await progress(page)).toBeUndefined();
});

test('persists opt-in and auto-skips during playback after reload', async ({
  page,
}) => {
  await openVideo(page);
  const checkbox = page.getByRole('checkbox', { name: preference });
  await checkbox.check();
  await openVideo(page);
  await expect(checkbox).toBeChecked();
  await page.evaluate(() => window.testVideo.playAt(6));
  await expect.poll(() => seeks(page)).toEqual([12]);
  await page.evaluate(() => window.testVideo.playAt(101));
  await expect(page).toHaveURL(/\/watch\/next-video$/);
  await checkbox.uncheck();
  await openVideo(page, 'next-video');
  await expect(checkbox).not.toBeChecked();
});

test('resumes inside an intro and auto-skips only once playing', async ({
  page,
}) => {
  await openVideo(page, 'early-intro');
  await page.getByRole('checkbox', { name: preference }).check();
  await page.evaluate(() => {
    localStorage.watchTimes = JSON.stringify({ 10: { watchTime: 7 } });
  });
  await openVideo(page, 'early-intro');
  await expect(youtubeFrame(page)).toHaveAttribute('src', /[?&]start=7(&|$)/);
  await page.evaluate(() => window.testVideo.pauseAt(7));
  await expect(page.getByRole('button', { name: intro })).toBeVisible();
  expect(await seeks(page)).toEqual([]);
  await page.evaluate(() => window.testVideo.playAt(7));
  await expect.poll(() => seeks(page)).toEqual([12]);
  await expect
    .poll(() => progress(page))
    .toEqual({
      watchTime: 12,
      duration: 120,
    });
});

test('ignores invalid and overlapping intros, while valid outros still work', async ({
  page,
}) => {
  await openVideo(page, 'bad-timings');
  const checkbox = page.getByRole('checkbox', { name: preference });
  await checkbox.check();
  await page.evaluate(() => window.testVideo.playAt(108));
  await expect
    .poll(() => progress(page))
    .toEqual({
      watchTime: 108,
      duration: 120,
    });
  await expect(page.getByRole('button', { name: intro })).toHaveCount(0);
  await expect(page.getByRole('button', { name: outro })).toHaveCount(0);
  expect(await seeks(page)).toEqual([]);

  await openVideo(page, 'overlapping');
  await checkbox.uncheck();
  await page.evaluate(() => window.testVideo.playAt(100));
  await expect(page.getByRole('button', { name: intro })).toHaveCount(0);
  await page.evaluate(() => window.testVideo.playAt(105));
  await page.getByRole('button', { name: outro }).click();
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();

  await openVideo(page, 'legacy');
  await page.evaluate(() => window.testVideo.playAt(105));
  await page.getByRole('button', { name: outro }).click();
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();
});

test('unfilled timings leave normal playback and progress cleanup intact', async ({
  page,
}) => {
  await openVideo(page, 'unmarked');
  await page.getByRole('checkbox', { name: preference }).check();
  await page.evaluate(() => window.testVideo.playAt(40));
  await expect
    .poll(() => progress(page))
    .toEqual({
      watchTime: 40,
      duration: 120,
    });
  await expect(page.getByRole('button', { name: intro })).toHaveCount(0);
  await expect(page.getByRole('button', { name: outro })).toHaveCount(0);
  expect(await seeks(page)).toEqual([]);
  await finishVideo(page);
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();
  expect(await progress(page)).toBeUndefined();
});
