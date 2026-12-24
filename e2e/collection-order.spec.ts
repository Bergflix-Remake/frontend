import { expect, test, type Page } from '@playwright/test';

const entries = [
  { documentId: 'alps', title: 'Alpen' },
  { documentId: 'summits', title: 'Gipfel' },
  { documentId: 'valleys', title: 'Täler' },
];

async function mockCollections(page: Page) {
  const cms = {
    order: entries.map(({ documentId }) => documentId),
    editorReads: 0,
    writes: 0,
    failSave: false,
  };
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, PUT, OPTIONS',
    };
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers });
    }

    const collections = cms.order.map((documentId) => {
      const index = entries.findIndex(
        (entry) => entry.documentId === documentId,
      );
      return { id: index + 1, ...entries[index] };
    });

    if (url.pathname === '/api/collections') {
      expect(url.searchParams.get('sort[0]')).toBe('position:asc');
      expect(url.searchParams.get('sort[1]')).toBe('id:asc');
      // One row per page to exercise moving a collection across pages.
      const pageNumber = Number(url.searchParams.get('pagination[page]'));
      return route.fulfill({
        headers,
        json: {
          data: collections.slice(pageNumber - 1, pageNumber),
          meta: { pagination: { pageCount: collections.length } },
        },
      });
    }

    if (url.pathname === '/api/collection-order') {
      if (request.method() === 'GET') cms.editorReads++;
      if (request.headers().authorization !== 'Bearer editor') {
        return route.fulfill({ status: 403, headers });
      }
      if (request.method() === 'GET') {
        return route.fulfill({ headers, json: { data: collections } });
      }

      expect(request.method()).toBe('PUT');
      cms.writes++;
      const { expectedOrder, order } = request.postDataJSON().data;
      if (expectedOrder.join() !== cms.order.join()) {
        return route.fulfill({ status: 409, headers });
      }
      if (cms.failSave) return route.fulfill({ status: 500, headers });
      expect([...order].sort()).toEqual([...cms.order].sort());
      cms.order = order;
      return route.fulfill({ status: 204, headers });
    }

    return route.fulfill({ headers, json: { data: [] } });
  });
  return cms;
}

const openEditor = (page: Page) =>
  page.getByRole('button', { name: 'Sammlungen verschieben' });
const rows = (page: Page) =>
  page
    .locator('.home-container')
    .getByRole('heading', { name: /^(Alpen|Gipfel|Täler)$/ });

test('editor saves one order visible after reload and to a visitor', async ({
  baseURL,
  page,
}) => {
  const cms = await mockCollections(page);
  await page
    .context()
    .addCookies([{ name: 'strapi_jwt', value: 'editor', url: baseURL! }]);
  await page.goto('/home');
  await expect(rows(page)).toHaveText(['Alpen', 'Gipfel', 'Täler']);
  await openEditor(page).click();
  await expect(
    page.getByRole('button', { name: 'Alpen: Nach oben' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Täler: Nach unten' }),
  ).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Speichern' })).toBeDisabled();

  await page.getByRole('button', { name: 'Täler: Nach oben' }).press('Enter');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(openEditor(page)).toBeFocused();
  expect(cms.writes).toBe(0);

  await openEditor(page).click();
  const moveUp = page.getByRole('button', { name: 'Täler: Nach oben' });
  await moveUp.click();
  await moveUp.click();
  await expect(rows(page)).toHaveText(['Alpen', 'Gipfel', 'Täler']);
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status')).toHaveText('Reihenfolge gespeichert.');
  await expect(rows(page)).toHaveText(['Täler', 'Alpen', 'Gipfel']);
  expect(cms.writes).toBe(1);

  await page.reload();
  await expect(rows(page)).toHaveText(['Täler', 'Alpen', 'Gipfel']);
  await openEditor(page).click();
  await expect(
    page.getByRole('button', { name: 'Täler: Nach oben' }),
  ).toBeDisabled();

  await page.context().clearCookies();
  const editorReads = cms.editorReads;
  await page.reload();
  await expect(rows(page)).toHaveText(['Täler', 'Alpen', 'Gipfel']);
  await expect(openEditor(page)).toHaveCount(0);
  expect(cms.editorReads).toBe(editorReads);
});

test('ordinary accounts cannot open the editor', async ({ page }) => {
  await mockCollections(page);
  await page.addInitScript(() => localStorage.setItem('strapi_jwt', 'member'));
  const forbidden = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/collection-order' &&
      response.request().method() === 'GET',
  );
  await page.goto('/home');
  expect((await forbidden).status()).toBe(403);
  await expect(rows(page)).toHaveText(['Alpen', 'Gipfel', 'Täler']);
  await expect(openEditor(page)).toHaveCount(0);
});

test('failed saves leave Home unchanged and stale edits require a reload', async ({
  page,
}) => {
  const cms = await mockCollections(page);
  await page.addInitScript(() => localStorage.setItem('strapi_jwt', 'editor'));
  await page.goto('/home');
  await expect(rows(page)).toHaveText(['Alpen', 'Gipfel', 'Täler']);
  await openEditor(page).click();
  await page.getByRole('button', { name: 'Alpen: Nach unten' }).click();

  const save = page.getByRole('button', { name: 'Speichern' });
  cms.failSave = true;
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Die Reihenfolge konnte nicht gespeichert werden.',
  );
  await expect(rows(page)).toHaveText(['Alpen', 'Gipfel', 'Täler']);
  await expect(save).toBeEnabled();

  cms.failSave = false;
  cms.order = ['valleys', 'alps', 'summits'];
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Die Reihenfolge wurde geändert.',
  );
  await page.getByRole('button', { name: 'Neu laden' }).click();
  await expect(save).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Täler: Nach oben' }),
  ).toBeDisabled();
  await expect(rows(page)).toHaveText(['Täler', 'Alpen', 'Gipfel']);
  expect(cms.writes).toBe(2);
});
