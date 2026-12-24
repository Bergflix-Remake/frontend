import { expect, test, type Page } from '@playwright/test';

type CollectionRow = {
  id: number;
  documentId: string;
  title: string;
  position?: number | null;
};

async function mockHome(page: Page, pages: CollectionRow[][]) {
  const reads: number[] = [];
  const unexpectedRequests: string[] = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
    };

    switch (`${request.method()} ${pathname}`) {
      case 'GET /api/collections': {
        expect(request.headers().authorization).toBeUndefined();
        expect(searchParams.get('status')).toBe('published');
        expect(searchParams.get('sort[0]')).toBeNull();
        const pageNumber = Number(searchParams.get('pagination[page]'));
        reads.push(pageNumber);
        return route.fulfill({
          headers,
          json: {
            data: pages[pageNumber - 1],
            meta: { pagination: { pageCount: pages.length } },
          },
        });
      }
      case 'GET /api/featured':
      case 'GET /api/videos':
      case 'GET /api/series':
        return route.fulfill({ headers, json: { data: [] } });
      default:
        unexpectedRequests.push(`${request.method()} ${pathname}`);
        return route.fulfill({ headers, status: 404 });
    }
  });
  return { reads, unexpectedRequests };
}

const collectionHeadings = (page: Page) =>
  page
    .locator('.home-container')
    .getByRole('heading')
    .filter({ hasNotText: /^(Blockbuster|Serien)$/ });

test('Home merges pages and displays the published order read-only', async ({
  page,
}) => {
  const { reads, unexpectedRequests } = await mockHome(page, [
    [
      { id: 21, documentId: 'alps', title: 'Alpen', position: 20 },
      { id: 10, documentId: 'lakes', title: 'Seen', position: null },
    ],
    [
      { id: 3, documentId: 'summits', title: 'Gipfel', position: 20 },
      { id: 5, documentId: 'valleys', title: 'Täler', position: 10 },
      { id: 6, documentId: 'forests', title: 'Wälder' },
    ],
  ]);
  await page.goto('/home');

  await expect(collectionHeadings(page)).toHaveText([
    'Täler',
    'Gipfel',
    'Alpen',
    'Wälder',
    'Seen',
  ]);
  expect(reads).toEqual([1, 2]);
  expect(unexpectedRequests).toEqual([]);
  await expect(
    page.getByRole('button', { name: 'Sammlungen verschieben' }),
  ).toHaveCount(0);
});

test('Home keeps the previous API order before position is set', async ({
  page,
}) => {
  const { reads, unexpectedRequests } = await mockHome(page, [
    [{ id: 12, documentId: 'alps', title: 'Alpen' }],
    [{ id: 3, documentId: 'valleys', title: 'Täler', position: null }],
  ]);
  await page.goto('/home');

  await expect(collectionHeadings(page)).toHaveText(['Alpen', 'Täler']);
  expect(reads).toEqual([1, 2]);
  expect(unexpectedRequests).toEqual([]);
});
