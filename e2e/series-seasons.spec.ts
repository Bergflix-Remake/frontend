import { expect, test } from '@playwright/test';
import { finishVideo, mockYouTube, youtubeFrame } from './fixtures/youtube';

function video(documentId: string, id: number, title: string, episode: number) {
  return {
    id,
    documentId,
    title,
    episode,
    year: '2024',
    age: 0,
    genre: 'Abenteuer',
    youtube_url: `https://www.youtube.com/watch?v=fixture${id}`,
  };
}

const first = {
  ...video('season-one-first', 11, 'Der Aufbruch', 1),
  season: 1,
};
const next = { ...video('season-one-next', 12, 'Die Rückkehr', 2), season: 1 };
const secondSeason = {
  ...video('season-two-first', 21, 'Ein neuer Weg', 1),
  season: 2,
};
const secondSeasonNext = {
  ...video('season-two-next', 22, 'Das Wiedersehen', 2),
  season: 2,
};
const unassigned = video('unassigned', 30, 'Die Sonderfolge', 2);
const modern = {
  id: 1,
  documentId: 'modern-series',
  title: 'Die Testserie',
  year: '2024',
  age: 0,
  genre: 'Abenteuer',
  videos: [secondSeasonNext, secondSeason, next, unassigned, first],
};
const legacyFirst = video('legacy-first', 41, 'Der Anfang', 1);
const legacyNext = { ...video('legacy-next', 42, 'Das Ende', 2), season: null };
const legacy = {
  ...modern,
  id: 2,
  documentId: 'legacy-series',
  title: 'Die alte Serie',
  videos: [legacyNext, legacyFirst],
};

test.beforeEach(async ({ page }) => {
  await page.route(
    /https:\/\/(?:www\.youtube(?:-nocookie)?\.com|cdn\.bergflix\.de)\//,
    (route) => route.abort(),
  );
  await mockYouTube(page);
  await page.route(/\/api\/(?:series|videos)(?:[/?]|$)/, async (route) => {
    const url = new URL(route.request().url());
    const [, , type, documentId] = url.pathname.split('/');
    const series = [modern, legacy];
    const videos = series.flatMap((serie) =>
      serie.videos.map((entry) => ({ ...entry, series: serie })),
    );
    const entries = type === 'series' ? series : videos;
    const numericId = url.searchParams.get('filters[id][$eq]');
    const data = documentId
      ? entries.find((entry) => entry.documentId === documentId)
      : entries.filter((entry) => entry.id === Number(numericId));

    await route.fulfill({
      status: data ? 200 : 404,
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: { data, meta: {} },
    });
  });
});

test('switches seasons on details and opens the chosen episode', async ({
  page,
}) => {
  await page.goto('/details/1');
  await expect(page).toHaveURL(/\/details\/modern-series$/);
  const season = page
    .locator('main')
    .getByRole('combobox', { name: 'Staffel', exact: true });

  await expect(page.getByText('5 Episoden')).toBeVisible();
  await expect(season.locator('option')).toHaveText([
    'Staffel 1',
    'Staffel 2',
    'Ohne Staffel',
  ]);
  await expect(
    page.getByRole('heading', { level: 3, name: /Der Aufbruch|Die Rückkehr/ }),
  ).toHaveText(['Der Aufbruch #1', 'Die Rückkehr #2']);
  await season.selectOption({ label: 'Ohne Staffel' });
  await expect(page.getByText('Die Sonderfolge')).toBeVisible();
  await expect(page.getByText('Der Aufbruch')).toHaveCount(0);
  await season.selectOption({ label: 'Staffel 2' });
  await page.getByText('Ein neuer Weg').click();

  await expect(page).toHaveURL(/\/watch\/season-two-first$/);
  const watchSeason = page
    .locator('article')
    .getByRole('combobox', { name: 'Staffel', exact: true });
  await expect(watchSeason.locator('option:checked')).toHaveText('Staffel 2');
  await expect(page.getByText('Spielt gerade...')).toBeVisible();
  await expect(
    page.locator('article').getByText('Das Wiedersehen'),
  ).toBeVisible();

  await watchSeason.selectOption({ label: 'Staffel 1' });
  await expect(page).toHaveURL(/\/watch\/season-two-first$/);
  await expect(page.getByText('Spielt gerade...')).toHaveCount(0);
  await page.locator('article').getByText('Der Aufbruch').click();
  await expect(page).toHaveURL(/\/watch\/season-one-first$/);
  await expect(watchSeason.locator('option:checked')).toHaveText('Staffel 1');
  await expect(page.getByText('Spielt gerade...')).toBeVisible();
});

test('autoplays within the playing season and stops at its end', async ({
  page,
}) => {
  await page.goto('/watch/11');
  await expect(page).toHaveURL(/\/watch\/season-one-first$/);
  const season = page.getByRole('combobox', { name: 'Staffel', exact: true });
  await season.selectOption({ label: 'Staffel 2' });
  await finishVideo(page);
  await expect(page).toHaveURL(/\/watch\/season-one-next$/);
  await expect(season.locator('option:checked')).toHaveText('Staffel 1');
  await expect(page.getByText('Spielt gerade...')).toBeVisible();

  await finishVideo(page);
  await expect(page.getByText('Danke fürs Ansehen!')).toBeVisible();
  await expect(page).toHaveURL(/\/watch\/season-one-next$/);
  await season.selectOption({ label: 'Staffel 2' });
  await page.getByText('Ein neuer Weg').click();
  await expect(page).toHaveURL(/\/watch\/season-two-first$/);
  await expect(youtubeFrame(page)).toBeVisible();
  await expect(page.getByText('Danke fürs Ansehen!')).toHaveCount(0);
});

test('series without seasons keeps its playlist order and autoplay', async ({
  page,
}) => {
  await page.goto('/details/legacy-series');
  await expect(
    page.getByRole('heading', { level: 3, name: /Das Ende|Der Anfang/ }),
  ).toHaveText(['Das Ende #2', 'Der Anfang #1']);
  const season = page.getByRole('combobox', { name: 'Staffel', exact: true });
  await expect(season).toHaveCount(0);
  await page.getByText('Der Anfang').click();
  await expect(page).toHaveURL(/\/watch\/legacy-first$/);
  await expect(page.getByText('Spielt gerade...')).toBeVisible();
  await expect(season).toHaveCount(0);
  await finishVideo(page);
  await expect(page).toHaveURL(/\/watch\/legacy-next$/);
  await expect(youtubeFrame(page)).toBeVisible();
});
