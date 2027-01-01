/* eslint-disable no-await-in-loop */
import { DEFAULT_OUTPUT_FILE_DIR } from '@/constants';
import { type GetPageContentParams } from '@/lib/crawler/crawler';
import {
  getDefaultDocumentPath,
  writeChapterContentBuffer,
} from '@/lib/crawler/fileUtils';
import { getLogContext, logError, logInfo } from '@/lib/crawler/logUtils';
import { type Metadata } from '@/lib/crawler/schema';
import { type WorkerHandlerFn } from '@/lib/crawler/worker';

const getPdf: WorkerHandlerFn<
  GetPageContentParams,
  undefined,
  Partial<Metadata>
> = async ({ resourceHref, chapterParams }, metadata) => {
  const { href } = resourceHref;
  const logContext = getLogContext(chapterParams, metadata, href);

  try {
    const pdfResponse = await fetch(href);
    const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer());

    const filePath = getDefaultDocumentPath({
      ...chapterParams,
      extension: 'pdf',
      documentTitle: metadata?.title,
    });

    logInfo(`Writing PDF to: ${filePath}`, logContext);

    writeChapterContentBuffer({
      params: chapterParams,
      baseDir: DEFAULT_OUTPUT_FILE_DIR,
      content: pdfBuffer,
      extension: 'pdf',
      documentTitle: metadata?.title,
      getFileName: () => filePath,
    });
  } catch (error) {
    logError(`Failed to download PDF: ${href}`, logContext, error as Error);
  }
};

export { getPdf };
