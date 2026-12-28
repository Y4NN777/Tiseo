import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { callsTo, memberAccount, memberSession, mockApi, problemResponse } from '../../test/api';
import { stubDialog } from '../../test/dialog';
import { jsonResponse, renderApp, setLanguages } from '../../test/render';
import { article, articleId, page } from './testFixtures';

const path = `/learn/articles/${articleId}`;
const mine = article({
  author: { id: memberAccount.id, username: 'awa', display_name: 'Awa Traoré' },
});
const withTag = (body: unknown, etag: string) => {
  const response = jsonResponse(body);
  response.headers.set('ETag', etag);
  return response;
};
const signedIn = { 'GET /auth/session': () => jsonResponse(memberSession) };

beforeEach(() => {
  setLanguages(['fr-FR']);
  stubDialog();
});

describe('Editing an article', () => {
  it('is offered to its author only', async () => {
    mockApi({ ...signedIn, [`GET ${path}`]: () => withTag(article(), '"v1"') });
    await renderApp(`/apprendre/articles/${articleId}`);
    await screen.findByRole('button', { name: 'Signaler' });
    expect(screen.queryByRole('button', { name: 'Modifier' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull();
  });

  it('sends only what changed, with the tag it read, then shows the new text', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...signedIn,
      [`GET ${path}`]: () => withTag(mine, '"v1"'),
      [`PATCH ${path}`]: () => withTag({ ...mine, title: 'Vérifier une signature' }, '"v2"'),
    });
    await renderApp(`/apprendre/articles/${articleId}`);
    await user.click(await screen.findByRole('button', { name: 'Modifier' }));

    const title = screen.getByRole('textbox', { name: /^Titre/ });
    expect(title).toHaveValue('Vérifier un webhook signé');
    // The API keeps these as they were published: the form does not offer them.
    const form = title.closest('form') as HTMLElement;
    expect(within(form).queryByRole('radiogroup', { name: 'Langue' })).toBeNull();
    expect(within(form).queryByRole('radiogroup', { name: 'Niveau' })).toBeNull();
    await user.clear(title);
    await user.type(title, 'Vérifier une signature');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Vérifier une signature' }),
    ).toBeInTheDocument();
    const [request] = callsTo(fetchMock, `PATCH ${path}`);
    expect(request?.headers.get('If-Match')).toBe('"v1"');
    expect(await request?.clone().json()).toEqual({ title: 'Vérifier une signature' });
  });

  it('removes the summary when it is emptied', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...signedIn,
      [`GET ${path}`]: () => withTag(mine, '"v1"'),
      [`PATCH ${path}`]: () => withTag(mine, '"v2"'),
    });
    await renderApp(`/apprendre/articles/${articleId}`);
    await user.click(await screen.findByRole('button', { name: 'Modifier' }));
    await user.clear(screen.getByRole('textbox', { name: /^Résumé/ }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => {
      expect(callsTo(fetchMock, `PATCH ${path}`)).toHaveLength(1);
    });
    expect(await callsTo(fetchMock, `PATCH ${path}`)[0]?.clone().json()).toEqual({ summary: '' });
  });

  it('leaves without a request when nothing changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...signedIn, [`GET ${path}`]: () => withTag(mine, '"v1"') });
    await renderApp(`/apprendre/articles/${articleId}`);
    await user.click(await screen.findByRole('button', { name: 'Modifier' }));
    const heading = screen.getByRole('heading', { level: 1, name: 'Modifier l’article' });
    expect(heading.parentElement).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    // The focus is back on the button that opened the form.
    expect(await screen.findByRole('button', { name: 'Modifier' })).toHaveFocus();
    expect(callsTo(fetchMock, `PATCH ${path}`)).toHaveLength(0);
  });

  it('keeps what was typed when the article changed meanwhile', async () => {
    const user = userEvent.setup();
    mockApi({
      ...signedIn,
      [`GET ${path}`]: () => withTag(mine, '"v1"'),
      [`PATCH ${path}`]: () => problemResponse(412, 'PRECONDITION_FAILED'),
    });
    await renderApp(`/apprendre/articles/${articleId}`);
    await user.click(await screen.findByRole('button', { name: 'Modifier' }));
    const title = screen.getByRole('textbox', { name: /^Titre/ });
    await user.type(title, ' en Go');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('button', { name: 'Recharger' })).toBeInTheDocument();
    expect(title).toHaveValue('Vérifier un webhook signé en Go');
  });

  it('keeps the other version where the author changed nothing', async () => {
    const user = userEvent.setup();
    let version = 1;
    const other = { ...mine, summary: 'Résumé écrit ailleurs.' };
    const fetchMock = mockApi({
      ...signedIn,
      [`GET ${path}`]: () => (version === 1 ? withTag(mine, '"v1"') : withTag(other, '"v2"')),
      [`PATCH ${path}`]: (request) => {
        version = 2;
        return request.headers.get('If-Match') === '"v2"'
          ? withTag({ ...other, title: 'Vérifier un webhook signé en Go' }, '"v3"')
          : problemResponse(412, 'PRECONDITION_FAILED');
      },
    });
    await renderApp(`/apprendre/articles/${articleId}`);
    await user.click(await screen.findByRole('button', { name: 'Modifier' }));
    await user.type(screen.getByRole('textbox', { name: /^Titre/ }), ' en Go');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await user.click(await screen.findByRole('button', { name: 'Recharger' }));
    expect(await screen.findByText('Dernière version chargée')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => {
      expect(callsTo(fetchMock, `PATCH ${path}`)).toHaveLength(2);
    });
    expect(await callsTo(fetchMock, `PATCH ${path}`)[1]?.clone().json()).toEqual({
      title: 'Vérifier un webhook signé en Go',
    });
  });

  it('keeps what was typed when reloading fails', async () => {
    const user = userEvent.setup();
    let isDown = false;
    const fetchMock = mockApi({
      ...signedIn,
      [`GET ${path}`]: () =>
        isDown ? problemResponse(500, 'INTERNAL_ERROR') : withTag(mine, '"v1"'),
      [`PATCH ${path}`]: () => problemResponse(412, 'PRECONDITION_FAILED'),
    });
    await renderApp(`/apprendre/articles/${articleId}`);
    await user.click(await screen.findByRole('button', { name: 'Modifier' }));
    const title = screen.getByRole('textbox', { name: /^Titre/ });
    await user.type(title, ' en Go');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    isDown = true;
    await user.click(await screen.findByRole('button', { name: 'Recharger' }));
    await waitFor(() => {
      expect(callsTo(fetchMock, `GET ${path}`)).toHaveLength(2);
    });
    expect(await screen.findByRole('button', { name: 'Recharger' })).toBeEnabled();
    expect(title).toBeInTheDocument();
    expect(title).toHaveValue('Vérifier un webhook signé en Go');
  });
});

describe('Taking an article back', () => {
  const askToRemove = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Retirer' }));
    return within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Retirer' });
  };

  it('asks first, then goes back to the articles', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...signedIn,
      [`GET ${path}`]: () => withTag(mine, '"v1"'),
      'GET /learn/articles': () => page([]),
      [`DELETE ${path}`]: () => new Response(null, { status: 204 }),
    });
    const { router } = await renderApp(`/apprendre/articles/${articleId}`);
    const confirm = await askToRemove(user);
    expect(callsTo(fetchMock, `DELETE ${path}`)).toHaveLength(0);
    await user.click(confirm);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/apprendre');
    });
    expect(callsTo(fetchMock, `DELETE ${path}`)).toHaveLength(1);
  });

  it('says why when it fails, and keeps the article', async () => {
    const user = userEvent.setup();
    mockApi({
      ...signedIn,
      [`GET ${path}`]: () => withTag(mine, '"v1"'),
      [`DELETE ${path}`]: () => problemResponse(403, 'EMAIL_NOT_VERIFIED'),
    });
    await renderApp(`/apprendre/articles/${articleId}`);
    await user.click(await askToRemove(user));
    expect(await screen.findByText('Confirmez d’abord votre adresse e-mail.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Vérifier un webhook');
  });
});
