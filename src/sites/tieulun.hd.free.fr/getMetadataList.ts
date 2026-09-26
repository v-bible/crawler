/* eslint-disable no-await-in-loop */
import { PlaywrightBlocker } from '@ghostery/adblocker-playwright';
import { format, parse } from 'date-fns';
import { chromium, devices } from 'playwright';
import z from 'zod';
import { getDocumentId } from '@/lib/crawler/getId';
import { type LogContext, logError, logInfo } from '@/lib/crawler/logUtils';
import {
  type MetadataInput,
  MetadataOutput,
  MetadataSchema,
} from '@/lib/crawler/schema';

export const getMetadataList = async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext(devices['Desktop Chrome']);
  const page = await context.newPage();

  PlaywrightBlocker.fromPrebuiltAdsAndTracking(fetch).then((blocker) => {
    blocker.enableBlockingInPage(page);
  });

  await page.goto(
    'https://tieulun.hd.free.fr/index.php/sachtongiao/sachtongiaoconggiao',
    {
      waitUntil: 'load',
      timeout: 5000 * 60, // 5 minute,
    },
  );

  const frame = page.frameLocator('iframe#blockrandom');

  const metadataList: MetadataOutput[] = [];

  const paginationInfo = await frame
    .locator('div[class*="pagination-info"]')
    .first()
    .textContent();

  const totalPagesMatch = paginationInfo?.match(/\/\s*(\d+)/);
  const totalPages = totalPagesMatch ? parseInt(totalPagesMatch[1]!, 10) : 1;

  let documentNumber = 1;

  // eslint-disable-next-line no-restricted-syntax
  for await (const currentPage of Array.from(
    { length: totalPages },
    (_, i) => i + 1,
  )) {
    const html = (
      await (
        await fetch(
          `https://tieulun.hd.free.fr/Sach.php?page=${currentPage}&cat1=TonGiao&cat2=CongGiao&cat3=`,
        )
      ).text()
    ).toString();

    await page.setContent(html, {
      waitUntil: 'domcontentloaded',
    });

    const bookLinks = await page.locator('div[class="result-item"]').all();

    // Capture the current value of documentNumber to avoid closure issues
    const baseDocumentNumber = documentNumber;

    const bookHrefs = await Promise.all(
      bookLinks.map(async (link, idx) => {
        const currentDocumentNumber = baseDocumentNumber + idx;
        const href = await link
          .locator('a[class*="action-btn download-btn"]')
          .first()
          .getAttribute('href');
        if (!href) {
          return [];
        }

        const title =
          (
            await link.locator('div[class*="item-title"]').textContent()
          )?.trim() || '';

        let author = '';

        const isAuthorElementPresent =
          (await link.locator('div[class*="item-author"]').count()) > 0;
        if (isAuthorElementPresent) {
          author = (
            (
              await link.locator('div[class*="item-author"]').textContent()
            )?.trim() || ''
          ).replace('👤 Tác giả: ', '');
        }

        let publishedDate = '';

        const isDateElementPresent =
          (await link.locator('div[class*="date-info"]').count()) > 0;
        if (isDateElementPresent) {
          publishedDate = (
            (
              await link.locator('div[class*="date-info"]').textContent()
            )?.trim() || ''
          ).replace('📅 Ngày: ', '');
        }

        const parsedDate = parse(publishedDate, 'yyyy-MM-dd', new Date());
        const formattedDate = format(parsedDate, 'dd/MM/yyyy');

        const metadata = {
          documentNumber: currentDocumentNumber,
          documentId: getDocumentId({
            documentNumber: currentDocumentNumber,
            domain: 'R',
            subDomain: 'C',
            genre: 'Z',
          }),
          title,
          author,
          publishedTime: formattedDate,
          sourceType: 'web',
          sourceURL: `https://tieulun.hd.free.fr/${href}`,
          language: 'Việt',
          genre: {
            code: 'Z',
            category: 'others',
            vietnamese: 'Khác',
          },
          tags: [],
          // NOTE: Set this to trigger chapter fetching
          hasChapters: true,
        } satisfies MetadataInput;

        const parsedMetadata = MetadataSchema.safeParse(metadata);

        if (!parsedMetadata.success) {
          const errorContext: LogContext = {
            documentId: metadata.documentId,
            resourceHref: href,
            metadata: {
              title: metadata.title,
              source: 'tieulun.hd.free.fr',
            },
          };
          logError(
            `Invalid metadata parsed from tieulun.hd.free.fr: ${JSON.stringify(metadata)}. Errors: ${z.treeifyError(
              parsedMetadata.error,
            )}`,
            errorContext,
          );
          return [];
        }

        const infoContext: LogContext = {
          documentId: parsedMetadata.data.documentId,
          resourceHref: href,
          metadata: {
            title,
            source: 'tieulun.hd.free.fr',
          },
        };
        logInfo(`Fetched: ${title} - ${href}`, infoContext);

        return [parsedMetadata.data];
      }),
    );

    documentNumber += bookLinks.length;

    metadataList.push(...bookHrefs.flat());
  }
  await context.close();
  await browser.close();

  return metadataList;
};
