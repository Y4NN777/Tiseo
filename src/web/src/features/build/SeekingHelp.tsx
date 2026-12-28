import { Button } from '@astryxdesign/core/Button';
import { HStack } from '@astryxdesign/core/HStack';
import { countryName } from '../../components/CountryCode';
import { ErrorState } from '../../components/ErrorState';
import { List, ListRow } from '../../components/List';
import { Meta, MetaItem } from '../../components/Meta';
import { Section } from '../../components/Section';
import { TopicList } from '../../components/TopicTag';
import { useI18n } from '../../i18n/I18nProvider';
import { levelKey, timeKey } from './present';
import { useOpenNeeds, type ProjectFilters } from './queries';

/** How many skills a row shows. */
const ROW_SKILLS = 3;

/**
 * What the projects are looking for, the latest first, under the country and the skill chosen for the projects. An aid
 * above the projects: nothing is shown when there is no need, when they cannot be read, or under a filter needs do not
 * have.
 */
export function SeekingHelp({ filters }: { filters: ProjectFilters }) {
  const { t, locale } = useI18n();
  const isAsked = !filters.q && !filters.stage && !filters.technology;
  const needs = useOpenNeeds(filters, isAsked);
  const items = needs.data?.pages.flatMap((page) => page.items) ?? [];
  if (!isAsked || items.length === 0) return null;
  return (
    <Section title={t('project.seeks.title')}>
      <List label={t('project.seeks.title')}>
        {items.map(({ need, project }) => (
          <ListRow
            key={need.id}
            title={need.title}
            href={`/build/${project.id}?tab=needs`}
            lang={need.lang}
            meta={
              <Meta>
                <MetaItem>{project.name}</MetaItem>
                {project.country_code ? (
                  <MetaItem>{countryName(project.country_code, locale)}</MetaItem>
                ) : null}
                {need.time_commitment ? (
                  <MetaItem>{t(timeKey(need.time_commitment))}</MetaItem>
                ) : null}
                {need.level ? <MetaItem>{t(levelKey(need.level))}</MetaItem> : null}
                {need.skills.length > 0 ? (
                  <TopicList ids={need.skills.slice(0, ROW_SKILLS)} />
                ) : null}
              </Meta>
            }
          />
        ))}
      </List>
      {needs.isFetchNextPageError ? (
        <ErrorState error={needs.error} onRetry={() => void needs.fetchNextPage()} />
      ) : null}
      {needs.hasNextPage && !needs.isFetchNextPageError ? (
        <HStack hAlign="center">
          <Button
            variant="ghost"
            label={t('build.more')}
            isLoading={needs.isFetchingNextPage}
            onClick={() => void needs.fetchNextPage()}
          />
        </HStack>
      ) : null}
    </Section>
  );
}
