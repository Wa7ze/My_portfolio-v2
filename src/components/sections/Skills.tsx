import { skillGroups, skillRoute } from '../../content/skills';
import { wire } from '../../content/strings';
import { useLocale } from '../../state/locale';
import { Section } from '../layout/Section';
import { Chip, PacketHead } from '../ui/Panel';

/**
 * Section 2 — skills (#skills). Legacy lib/sections/s2_gateway_skills.dart: groups as route-table
 * entries. Each group is a packet: its route line is the header, its skills the payload.
 */
export function Skills() {
  const { t, locale } = useLocale();

  return (
    <Section id="skills" headingId="skills-title" title={t.skillsTitle}>
      <div className="mt-10 grid gap-5 @xl:grid-cols-2">
        {skillGroups.map((group) => {
          const name = group.name[locale];
          return (
            <article key={group.name.en} className="panel" aria-label={name}>
              <PacketHead>
                <p className="flex min-w-0 flex-wrap items-baseline gap-2">
                  <span className="font-bold text-warm">{wire.skillRoutePrefix}</span>
                  <span className="truncate text-fg-3">{skillRoute(name)}</span>
                </p>
              </PacketHead>
              <div className="p-6 sm:p-7">
                <h3 className="text-h3 font-semibold text-fg">{name}</h3>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {group.skills[locale].map((skill) => (
                    <Chip key={skill}>{skill}</Chip>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}
