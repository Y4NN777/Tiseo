import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/http';
import type { components } from '../../api/schema';
import { useI18n } from '../../i18n/I18nProvider';
import { FailureNotice } from '../identity/notices';
import { ArticleForm } from './ArticleForm';
import {
  useRemoveArticle,
  useUpdateArticle,
  type Article,
  type ArticleUpdate,
  type ArticleWithTag,
} from './queries';

/** Only the fields that changed: an emptied summary is sent empty and a cover taken off is sent null, which removes them. */
export function changesOf(
  article: Article,
  draft: components['schemas']['ArticleCreate'],
): ArticleUpdate {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const summary = draft.summary ?? '';
  const cover = draft.cover ?? null;
  return {
    ...(draft.type === article.type ? {} : { type: draft.type }),
    ...(draft.title === article.title ? {} : { title: draft.title }),
    ...(summary === article.summary ? {} : { summary }),
    ...(draft.body_md === article.body_md.trim() ? {} : { body_md: draft.body_md }),
    ...(same(draft.tags, article.tags) ? {} : { tags: draft.tags }),
    ...(same(cover, article.cover ?? null) ? {} : { cover }),
  };
}

/**
 * The form that corrects a published article. It works on the version it was opened with, whatever is read again behind
 * it: only what the author changed is sent. When another version was saved meanwhile, the server refuses; « Recharger »
 * takes the tag of that version, so what the author did not touch keeps its latest value.
 */
export function EditArticle({
  data,
  onDone,
  onReload,
}: {
  data: ArticleWithTag;
  onDone: () => void;
  /** Reads the article again; undefined when it failed. */
  onReload: () => Promise<ArticleWithTag | undefined>;
}) {
  const { t } = useI18n();
  const [article] = useState(data.article);
  const [etag, setEtag] = useState(data.etag);
  const [reload, setReload] = useState<'no' | 'pending' | 'done'>('no');
  const update = useUpdateArticle(article.id);
  const onReloadClick = async () => {
    setReload('pending');
    const latest = await onReload();
    if (latest) setEtag(latest.etag);
    setReload(latest ? 'done' : 'no');
  };
  return (
    <ArticleForm
      edited={article}
      onCancel={onDone}
      onSubmit={async (draft) => {
        setReload('no');
        const body = changesOf(article, draft);
        if (Object.keys(body).length > 0) {
          // Without an ETag the edit cannot be sent safely: answer like a stale version (reload prompt).
          if (!etag) throw new ApiError({ status: 412, code: 'PRECONDITION_FAILED' });
          await update.mutateAsync({ body, etag });
        }
        onDone();
      }}
      failureNotice={(error) =>
        error instanceof ApiError && error.code === 'PRECONDITION_FAILED' ? (
          <div role={reload === 'done' ? 'status' : 'alert'}>
            {reload === 'done' ? (
              <Banner
                status="info"
                title={t('learn.stale.done.title')}
                description={t('learn.stale.done.body')}
                collapsible={false}
              />
            ) : (
              <Banner
                status="warning"
                title={t('learn.stale.title')}
                description={t('learn.stale.body')}
                collapsible={false}
                endContent={
                  <Button
                    label={t('learn.stale.reload')}
                    isLoading={reload === 'pending'}
                    onClick={() => void onReloadClick()}
                  />
                }
              />
            )}
          </div>
        ) : undefined
      }
    />
  );
}

/** What an author does with a published article: correct it, or take it off the site after a confirmation. */
export function OwnArticleActions({
  id,
  onEdit,
  isBack,
}: {
  id: string;
  onEdit: () => void;
  /** The form has just been left: the focus comes back to the button that opened it. */
  isBack: boolean;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const remove = useRemoveArticle(id);
  const [isOpen, setOpen] = useState(false);
  const edit = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isBack) edit.current?.focus();
  }, [isBack]);
  return (
    <>
      <Button ref={edit} variant="ghost" label={t('learn.edit')} onClick={onEdit} />
      <Button
        variant="ghost"
        label={t('learn.remove')}
        onClick={() => {
          setOpen(true);
        }}
      />
      {remove.isError ? <FailureNotice error={remove.error} /> : null}
      <AlertDialog
        isOpen={isOpen}
        onOpenChange={setOpen}
        title={t('learn.remove.title')}
        description={t('learn.remove.body')}
        cancelLabel={t('learn.form.cancel')}
        actionLabel={t('learn.remove')}
        isActionLoading={remove.isPending}
        onAction={() => {
          remove.mutate(undefined, {
            onSuccess: () => void navigate({ to: '/apprendre' }),
            onError: () => {
              setOpen(false);
            },
          });
        }}
      />
    </>
  );
}
