const { test, expect } = require('@playwright/test');

const pages = [
  ['commande-bilt.html', 'univers.html', /Retour aux Sélections/],
  ['mes-commandes.html', 'tarifs-pro.html', /Espace PRO/],
  ['neobath-anima-interactif.html', 'neobath-catalogues-interactifs.html', /Retour aux catalogues Neobath/],
];

for (const [pageName, backHref, backName] of pages) {
  test(`le logo rond revient à l’accueil depuis ${pageName}`, async ({ page, isMobile }) => {
    await page.goto(`/${pageName}`, { waitUntil: 'domcontentloaded' });
    const header = page.locator('header').first();
    const logo = header.getByRole('link', { name: 'Accueil Le Roy Factory', exact: true });
    const image = logo.locator('img');
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute('src', /\/logo03lrf\.png(?:\?.*)?$/);
    await expect(header.getByRole('link', { name: backName })).toHaveAttribute('href', backHref);
    await Promise.all([
      page.waitForURL(/\/(?:index\.html)?$/, { waitUntil: 'commit' }),
      isMobile ? image.tap() : image.click(),
    ]);
  });
}
