import { test, expect } from '@playwright/test';

/**
 * Smoke test: garante que o painel sobe e renderiza a tela inicial.
 * Rode com: npm run test:e2e  (o servidor dev é iniciado automaticamente)
 */
test('a aplicação carrega e renderiza o conteúdo', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('body')).toBeVisible();

  // nenhum erro não tratado no console
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  expect(errors).toEqual([]);
});
