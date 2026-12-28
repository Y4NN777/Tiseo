import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { callsTo, mockApi, problemResponse } from '../../test/api';
import { jsonResponse, renderApp, setLanguages } from '../../test/render';
import { need, page, project, projectId } from './testFixtures';

const asked = (n: number) => ({
  need: need({
    id: `e1000000-0000-4000-8000-00000000000${String(n)}`,
    title: `Besoin ${String(n)}`,
  }),
  project: { id: projectId, name: 'kora-sdk', country_code: 'SN' },
});
const needs = (items: unknown[], next: string | null = null) =>
  jsonResponse({ items, next_cursor: next });
const projects = { 'GET /projects': () => page([project()]) };
const region = () => screen.findByRole('region', { name: 'On cherche quelqu’un' });

beforeEach(() => {
  setLanguages(['fr-FR']);
});

describe('What projects are looking for', () => {
  it('leads from a need to the needs of its project', async () => {
    mockApi({ ...projects, 'GET /contribution-needs': () => needs([asked(1)]) });
    await renderApp('/build');
    const block = within(await region());
    expect(block.getByRole('link', { name: 'Besoin 1' })).toHaveAttribute(
      'href',
      `/build/${projectId}?tab=needs`,
    );
    expect(block.getByText('kora-sdk')).toBeInTheDocument();
    expect(block.getByText('Sénégal')).toBeInTheDocument();
    expect(block.getByText('2 à 5 h par semaine')).toBeInTheDocument();
  });

  it('follows the country and the skill chosen for the projects', async () => {
    const fetchMock = mockApi({ ...projects, 'GET /contribution-needs': () => needs([asked(1)]) });
    await renderApp('/build?country=SN&skill=go');
    await region();
    const [request] = callsTo(fetchMock, 'GET /contribution-needs');
    expect(Object.fromEntries(new URL(request?.url ?? '').searchParams)).toEqual({
      limit: '3',
      country: 'SN',
      skill: 'go',
    });
  });

  it('asks nothing under a filter the needs do not have', async () => {
    const fetchMock = mockApi({ ...projects, 'GET /contribution-needs': () => needs([asked(1)]) });
    await renderApp('/build?q=sms');
    await screen.findByRole('link', { name: 'kora-sdk' });
    expect(callsTo(fetchMock, 'GET /contribution-needs')).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'On cherche quelqu’un' })).toBeNull();
  });

  it('adds the next ones on demand', async () => {
    const user = userEvent.setup();
    mockApi({
      ...projects,
      'GET /contribution-needs': (request) =>
        new URL(request.url).searchParams.has('cursor')
          ? needs([asked(2)])
          : needs([asked(1)], 'next'),
    });
    await renderApp('/build');
    const block = within(await region());
    await user.click(block.getByRole('button', { name: 'Afficher plus' }));
    expect(await block.findByRole('link', { name: 'Besoin 2' })).toBeInTheDocument();
    expect(block.getByRole('link', { name: 'Besoin 1' })).toBeInTheDocument();
    expect(block.queryByRole('button', { name: 'Afficher plus' })).toBeNull();
  });

  it('says when the next ones cannot be read, and tries again', async () => {
    const user = userEvent.setup();
    let isDown = true;
    mockApi({
      ...projects,
      'GET /contribution-needs': (request) => {
        if (!new URL(request.url).searchParams.has('cursor')) return needs([asked(1)], 'next');
        return isDown ? problemResponse(500, 'INTERNAL_ERROR') : needs([asked(2)]);
      },
    });
    await renderApp('/build');
    const block = within(await region());
    await user.click(block.getByRole('button', { name: 'Afficher plus' }));
    const again = await block.findByRole('button', { name: 'Réessayer' });
    expect(block.getByRole('link', { name: 'Besoin 1' })).toBeInTheDocument();
    isDown = false;
    await user.click(again);
    expect(await block.findByRole('link', { name: 'Besoin 2' })).toBeInTheDocument();
  });

  it.each([
    ['nobody is looking for help', () => needs([])],
    ['they cannot be read', () => problemResponse(500, 'INTERNAL_ERROR')],
  ])('leaves the projects alone when %s', async (_, answer) => {
    const fetchMock = mockApi({ ...projects, 'GET /contribution-needs': answer });
    await renderApp('/build');
    await screen.findByRole('link', { name: 'kora-sdk' });
    await waitFor(() => {
      expect(callsTo(fetchMock, 'GET /contribution-needs')).toHaveLength(1);
    });
    expect(screen.queryByRole('region', { name: 'On cherche quelqu’un' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
