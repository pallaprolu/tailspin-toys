import { test, expect, type Response } from '@playwright/test';

test.describe('Game Listing and Navigation', () => {
  test('should display games with titles on index page', async ({ page }) => {
    await test.step('Navigate to homepage', async () => {
      await page.goto('/');
    });

    await test.step('Verify games grid is visible', async () => {
      const gamesGrid = page.getByTestId('games-grid');
      await expect(gamesGrid).toBeVisible();
    });

    await test.step('Verify game cards are displayed', async () => {
      const gameCards = page.getByTestId('game-card');
      await expect(gameCards.first()).toBeVisible();
      expect(await gameCards.count()).toBeGreaterThan(0);
    });

    await test.step('Verify game cards have titles with content', async () => {
      const gameCards = page.getByTestId('game-card');
      await expect(gameCards.first().getByTestId('game-title')).toBeVisible();
      await expect(gameCards.first().getByTestId('game-title')).not.toBeEmpty();
    });
  });

  test('should navigate to correct game details page when clicking on a game', async ({ page }) => {
    let gameId: string | null;
    let gameTitle: string | null;

    await test.step('Navigate to homepage and wait for games to load', async () => {
      await page.goto('/');
      const gamesGrid = page.getByTestId('games-grid');
      await expect(gamesGrid).toBeVisible();
    });

    await test.step('Get first game information and click it', async () => {
      const firstGameCard = page.getByTestId('game-card').first();
      gameId = await firstGameCard.getAttribute('data-game-id');
      gameTitle = await firstGameCard.getAttribute('data-game-title');
      await firstGameCard.click();
    });

    await test.step('Verify navigation to game details page', async () => {
      await expect(page).toHaveURL(`/game/${gameId}`);
      await expect(page.getByTestId('game-details')).toBeVisible();
    });

    await test.step('Verify game title matches clicked game', async () => {
      if (gameTitle) {
        await expect(page.getByTestId('game-details-title')).toHaveText(gameTitle);
      }
    });
  });

  test.describe('Game Filters', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('game-filters')).toBeVisible();
    });

    test('filters by one or more categories', async ({ page }) => {
      const visibleCards = page.locator('[data-testid="game-card"]:not(.hidden)');

      await test.step('Select one category', async () => {
        await page.getByRole('checkbox', { name: 'Strategy' }).check();

        await expect(visibleCards).toHaveCount(4);
        await expect(page.getByTestId('filter-results')).toHaveText('Showing 4 of 21 games');
        await expect(visibleCards.getByTestId('game-category')).toHaveText([
          'Strategy',
          'Strategy',
          'Strategy',
          'Strategy',
        ]);
      });

      await test.step('Add a second category', async () => {
        await page.getByRole('checkbox', { name: 'Puzzle' }).check();

        await expect(visibleCards).toHaveCount(8);
        await expect(page.getByTestId('filter-results')).toHaveText('Showing 8 of 21 games');
        await expect(
          visibleCards.getByTestId('game-category').filter({ hasText: 'Strategy' }),
        ).toHaveCount(4);
        await expect(
          visibleCards.getByTestId('game-category').filter({ hasText: 'Puzzle' }),
        ).toHaveCount(4);
      });
    });

    test('filters by publisher', async ({ page }) => {
      await page.getByLabel('Publisher').selectOption({ label: 'CodeForge Studios' });

      const visibleCards = page.locator('[data-testid="game-card"]:not(.hidden)');
      await expect(visibleCards).toHaveCount(6);
      await expect(visibleCards.getByTestId('game-publisher')).toHaveText([
        'CodeForge Studios',
        'CodeForge Studios',
        'CodeForge Studios',
        'CodeForge Studios',
        'CodeForge Studios',
        'CodeForge Studios',
      ]);
    });

    test('combines category and publisher filters', async ({ page }) => {
      await page.getByRole('checkbox', { name: 'Strategy' }).check();
      await page.getByLabel('Publisher').selectOption({ label: 'DevMasters Inc.' });

      const visibleCards = page.locator('[data-testid="game-card"]:not(.hidden)');
      await expect(visibleCards).toHaveCount(1);
      await expect(visibleCards.getByTestId('game-title')).toHaveText('Pipeline Conquest');
      await expect(page.getByTestId('filter-results')).toHaveText('Showing 1 of 21 games');
    });

    test('clears all active filters', async ({ page }) => {
      const strategyFilter = page.getByRole('checkbox', { name: 'Strategy' });
      const publisherFilter = page.getByLabel('Publisher');
      const clearButton = page.getByRole('button', { name: 'Clear filters' });

      await strategyFilter.check();
      await publisherFilter.selectOption({ label: 'GitHub Games' });
      await expect(clearButton).toBeEnabled();

      await clearButton.click();

      await expect(strategyFilter).not.toBeChecked();
      await expect(publisherFilter).toHaveValue('');
      await expect(clearButton).toBeDisabled();
      await expect(page.locator('[data-testid="game-card"]:not(.hidden)')).toHaveCount(21);
      await expect(page.getByTestId('filter-results')).toHaveText('Showing all 21 games');
    });

    test('supports keyboard filter activation', async ({ page }) => {
      const strategyFilter = page.getByRole('checkbox', { name: 'Strategy' });
      await strategyFilter.focus();

      await page.keyboard.press('Space');

      await expect(strategyFilter).toBeChecked();
      await expect(page.locator('[data-testid="game-card"]:not(.hidden)')).toHaveCount(4);
    });
  });

  test('should display game details with all required information', async ({ page }) => {
    await test.step('Navigate to specific game details page', async () => {
      await page.goto('/game/1');
      await expect(page.getByTestId('game-details')).toBeVisible();
    });

    await test.step('Verify game title is displayed', async () => {
      const gameTitle = page.getByTestId('game-details-title');
      await expect(gameTitle).toBeVisible();
      await expect(gameTitle).not.toBeEmpty();
    });

    await test.step('Verify game description is displayed', async () => {
      const gameDescription = page.getByTestId('game-details-description');
      await expect(gameDescription).toBeVisible();
      await expect(gameDescription).not.toBeEmpty();
    });

    await test.step('Verify publisher or category information is present', async () => {
      const publisherExists = await page.getByTestId('game-details-publisher').isVisible();
      const categoryExists = await page.getByTestId('game-details-category').isVisible();
      expect(publisherExists || categoryExists).toBeTruthy();

      if (publisherExists) {
        await expect(page.getByTestId('game-details-publisher')).not.toBeEmpty();
      }

      if (categoryExists) {
        await expect(page.getByTestId('game-details-category')).not.toBeEmpty();
      }
    });
  });

  test('should display a button to back the game', async ({ page }) => {
    await test.step('Navigate to game details page', async () => {
      await page.goto('/game/1');
      await expect(page.getByTestId('game-details')).toBeVisible();
    });

    await test.step('Verify back game button is visible and enabled', async () => {
      const backButton = page.getByTestId('back-game-button');
      await expect(backButton).toBeVisible();
      await expect(backButton).toContainText('Support This Game');
      await expect(backButton).toBeEnabled();
    });
  });

  test('should be able to navigate back to home from game details', async ({ page }) => {
    await test.step('Navigate to game details page', async () => {
      await page.goto('/game/1');
      await expect(page.getByTestId('game-details')).toBeVisible();
    });

    await test.step('Click back to all games link', async () => {
      const backLink = page.getByRole('link', { name: /back to all games/i });
      await expect(backLink).toBeVisible();
      await backLink.click();
    });

    await test.step('Verify navigation back to homepage', async () => {
      await expect(page).toHaveURL('/');
      await expect(page.getByTestId('games-grid')).toBeVisible();
    });
  });

  test('should return a 404 page for a non-existent game', async ({ page }) => {
    let response: Response | null;

    await test.step('Navigate to non-existent game', async () => {
      response = await page.goto('/game/99999');
    });

    await test.step('Verify a branded 404 page is served', async () => {
      expect(response?.status()).toBe(404);
      await expect(page).toHaveTitle(/Page Not Found - Tailspin Toys/);
      await expect(page.getByTestId('not-found')).toBeVisible();
      await expect(page.getByTestId('not-found-heading')).not.toBeEmpty();
      await expect(page.getByTestId('not-found-home-link')).toBeVisible();
    });
  });
});
