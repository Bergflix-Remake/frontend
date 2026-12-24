import { expect, test } from '@playwright/test';

const detachedError = 'The YouTube player is not attached to the DOM.';

declare global {
  interface Window {
    plyrCleanupFixture?: {
      ready: () => void;
      destroyAttempts: number;
      destroyedEvents: number;
    };
  }
}

for (const errorMessage of [
  detachedError,
  'Unexpected YouTube teardown error',
]) {
  test(`delayed YouTube teardown handles "${errorMessage}"`, async ({
    page,
    baseURL,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/plyr-cleanup-fixture') {
        return route.fulfill({
          contentType: 'text/html',
          body: `
            <div id="fixture"></div>
            <script type="module" src="/e2e/fixtures/plyr-cleanup.ts"></script>
          `,
        });
      }
      if (url.hostname === 'noembed.com') {
        return route.fulfill({
          json: { title: 'Plyr cleanup fixture', width: 1280, height: 720 },
        });
      }
      if (url.pathname.endsWith('/plyr.svg')) {
        return route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
        });
      }
      return url.origin === new URL(baseURL!).origin
        ? route.continue()
        : route.abort();
    });

    await page.addInitScript((destroyError) => {
      Object.assign(window, {
        YT: {
          Player: class {
            constructor(
              element: HTMLElement,
              {
                events,
              }: { events: { onReady: (event: { target: unknown }) => void } },
            ) {
              const iframe = document.createElement('iframe');
              iframe.id = element.id;
              element.replaceWith(iframe);

              const host = iframe.closest('.plyr')?.parentElement;
              const fixture = {
                ready: () => events.onReady({ target: this }),
                destroyAttempts: 0,
                destroyedEvents: 0,
              };
              window.plyrCleanupFixture = fixture;
              host?.addEventListener(
                'destroyed',
                () => fixture.destroyedEvents++,
              );
              this.destroy = () => {
                fixture.destroyAttempts++;
                if (!iframe.isConnected) throw new Error(destroyError);
                iframe.remove();
              };
            }

            destroy: () => void;
            getCurrentTime = () => 0;
            getDuration = () => 120;
            getAvailablePlaybackRates = () => [1];
            getPlaybackRate = () => 1;
            getVideoLoadedFraction = () => 1;
            mute = () => {};
            unMute = () => {};
            setVolume = () => {};
            setPlaybackRate = () => {};
            seekTo = () => {};
            stopVideo = () => {};
          },
        },
      });
    }, errorMessage);

    await page.goto('/plyr-cleanup-fixture');
    await expect
      .poll(() => page.evaluate(() => !!window.plyrCleanupFixture))
      .toBe(true);
    await page.getByRole('button', { name: 'Player schließen' }).click();
    await expect(page.locator('.plyr--youtube')).toHaveCount(0);
    await page.evaluate(() => window.plyrCleanupFixture!.ready());

    await expect
      .poll(() =>
        page.evaluate(() => window.plyrCleanupFixture!.destroyAttempts),
      )
      .toBe(1);
    if (errorMessage === detachedError) {
      await expect
        .poll(() =>
          page.evaluate(() => window.plyrCleanupFixture!.destroyedEvents),
        )
        .toBe(1);
      expect(errors).toEqual([]);
    } else {
      await expect.poll(() => errors).toEqual([errorMessage]);
    }
  });
}
