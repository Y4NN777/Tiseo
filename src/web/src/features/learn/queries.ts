import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query';
import { api, ApiError } from '../../api/http';
import type { components, operations } from '../../api/schema';
import type { LearnSearch } from './routeSearch';

/** Wire types of the Learn API, re-exported from the generated schema. */
export type ArticleSummary = components['schemas']['ArticleSummary'];
export type Article = components['schemas']['Article'];
/** The fields of an article its author changes; the others stay as they were published. */
export type ArticleUpdate = components['schemas']['ArticleUpdate'];
export type SeriesSummary = components['schemas']['SeriesSummary'];
export type TrainingSeries = components['schemas']['TrainingSeries'];

type ArticleQuery = NonNullable<operations['listLearnArticles']['parameters']['query']>;
type SeriesQuery = NonNullable<operations['listTrainingSeries']['parameters']['query']>;

/** The URL filters listLearnArticles serves. */
export type ArticleFilters = Omit<ArticleQuery, 'cursor' | 'limit'>;
/** The URL filters listTrainingSeries serves: no text search, no type. */
export type SeriesFilters = Omit<SeriesQuery, 'cursor' | 'limit'>;

/** Only the set filters, so an unfiltered key is `{}` and two equal filter sets share a cache entry. */
export function seriesFilters(search: LearnSearch): SeriesFilters {
  return {
    ...(search.topic ? { topic: search.topic } : {}),
    ...(search.level ? { level: search.level } : {}),
    ...(search.lang ? { lang: search.lang } : {}),
  };
}

/** The article types listLearnArticles filters on. Any other angle is picked among the articles received. */
const contractTypes = [
  'article',
  'tutorial',
  'experiment',
] as const satisfies readonly components['schemas']['ArticleType'][];

/** Article filters of a search: like `seriesFilters`, plus `q` and a `type` the contract has. */
export function articleFilters(search: LearnSearch): ArticleFilters {
  const type = contractTypes.find((known) => known === search.type);
  return {
    ...(search.q ? { q: search.q } : {}),
    ...(type ? { type } : {}),
    ...seriesFilters(search),
  };
}

/** One key factory; every variable a query function reads is in its key. */
export const learnKeys = {
  articles: (filters: ArticleFilters) => ['learn', 'articles', filters] as const,
  article: (id: string) => ['learn', 'article', id] as const,
  seriesList: (filters: SeriesFilters) => ['learn', 'series', filters] as const,
  series: (id: string) => ['learn', 'series-detail', id] as const,
};

/** Retries a query once, and only when the request never reached the server (`NETWORK`). */
function retryOnce(failures: number, error: unknown): boolean {
  return failures < 1 && error instanceof ApiError && error.code === 'NETWORK';
}

/** A filter change is a new key, so the list starts again at the first page (no stale cursor). */
export function useArticleList(filters: ArticleFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: learnKeys.articles(filters),
    // The list on screen stays until the next one is there: no blank between two filters.
    placeholderData: keepPreviousData,
    enabled,
    retry: retryOnce,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const query = { ...filters, ...(pageParam === null ? {} : { cursor: pageParam }) };
      const page = await api.call(() => api.client.GET('/learn/articles', { params: { query } }));
      return { items: page.items, nextCursor: page.next_cursor, total: page.total };
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** Infinite, cursor-paged training series for the filters, with the same caching rules as `useArticleList`. Public. */
export function useSeriesList(filters: SeriesFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: learnKeys.seriesList(filters),
    // The list on screen stays until the next one is there: no blank between two filters.
    placeholderData: keepPreviousData,
    enabled,
    retry: retryOnce,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const query = { ...filters, ...(pageParam === null ? {} : { cursor: pageParam }) };
      const page = await api.call(() => api.client.GET('/learn/series', { params: { query } }));
      return { items: page.items, nextCursor: page.next_cursor, total: page.total };
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** The article and the ETag it came with, which an edit must send back in If-Match. */
export interface ArticleWithTag {
  article: Article;
  etag: string | null;
}

/** Loads one article with its ETag. Public; a 404 surfaces as an `ApiError`. Replaced by `useUpdateArticle`. */
export function useArticle(id: string) {
  return useQuery({
    queryKey: learnKeys.article(id),
    retry: retryOnce,
    queryFn: async (): Promise<ArticleWithTag> => {
      let etag: string | null = null;
      const article = await api.call(async () => {
        const result = await api.client.GET('/learn/articles/{articleId}', {
          params: { path: { articleId: id } },
        });
        etag = result.response.headers.get('ETag');
        return result;
      });
      return { article, etag };
    },
  });
}

/** PATCH with If-Match; the answer carries the new ETag, which replaces the cached one. */
export function useUpdateArticle(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async ({ body, etag }: { body: ArticleUpdate; etag: string }) => {
      let next: string | null = null;
      const article = await api.call(async () => {
        const result = await api.client.PATCH('/learn/articles/{articleId}', {
          params: { path: { articleId: id }, header: { 'If-Match': etag } },
          body,
        });
        next = result.response.headers.get('ETag');
        return result;
      });
      return { article, etag: next } satisfies ArticleWithTag;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(learnKeys.article(id), updated);
      return queryClient.invalidateQueries({ queryKey: ['learn', 'articles'] });
    },
  });
}

/** Takes one's own article off the site. The lists and the series are read again. */
export function useRemoveArticle(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: () =>
      api.call(() =>
        api.client.DELETE('/learn/articles/{articleId}', { params: { path: { articleId: id } } }),
      ),
    // The article itself is left alone: its page is still on screen, and would show « not found » before leaving.
    onSuccess: () =>
      Promise.all(
        ['articles', 'series', 'series-detail'].map((part) =>
          queryClient.invalidateQueries({ queryKey: ['learn', part] }),
        ),
      ),
  });
}

const seriesQuery = (id: string) =>
  queryOptions({
    queryKey: learnKeys.series(id),
    retry: retryOnce,
    queryFn: () =>
      api.call(() =>
        api.client.GET('/learn/series/{seriesId}', { params: { path: { seriesId: id } } }),
      ),
  });

/** Loads one series with its steps. Public. */
export function useSeries(id: string) {
  return useQuery(seriesQuery(id));
}

/**
 * The steps of several series at once: a series summary does not carry them. A series that fails to load is
 * simply missing, the page shows it without its steps.
 */
export function useSeriesDetails(ids: readonly string[]) {
  const unique = [...new Set(ids)];
  return useQueries({
    queries: unique.map(seriesQuery),
    combine: (results) => ({
      pending: new Set(unique.filter((_, index) => results[index]?.isPending)),
      byId: new Map(results.flatMap(({ data }) => (data ? [[data.id, data] as const] : []))),
    }),
  });
}
