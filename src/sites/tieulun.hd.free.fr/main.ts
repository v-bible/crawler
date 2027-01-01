import { Crawler } from '@/lib/crawler/crawler';
import { getDefaultDocumentPath } from '@/lib/crawler/fileUtils';
import { filterChapterCheckpoint } from '@/lib/crawler/filterUtils';
import { sortCheckpointAsc } from '@/lib/crawler/sortUtils';
import { defineGetFileNameFunction, defineHandler } from '@/lib/crawler/worker';
import { getMetadataList } from '@/sites/tieulun.hd.free.fr/getMetadataList';
import { getPdf } from '@/sites/tieulun.hd.free.fr/getPdf';

export const crawler = new Crawler({
  name: 'tieulun.hd.free.fr',
  domain: 'R',
  subDomain: 'C',
  crawlerCount: 2,
  subTaskConcurrencyLimit: 4,
  getMetadata: getMetadataList,
  sortCheckpointTask: sortCheckpointAsc,
  filterCheckpointTask: filterChapterCheckpoint,
  getChapters: async ({ resourceHref }) => {
    // NOTE: These pages have no chapters
    return [
      {
        href: resourceHref.href,
        props: {
          chapterNumber: 1,
        },
      },
    ];
  },
  handlers: [
    defineHandler({
      handler: {
        name: 'getPdf',
        fn: getPdf,
        output: {
          extension: 'pdf',
          getFileName: defineGetFileNameFunction(getDefaultDocumentPath),
        },
      },
    }),
  ],
});

const main = async () => {
  await crawler.run();
};

// Run directly if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
