import { mayShow, type Approval } from '@/app/legal';
import type { Env } from '@/platform/config/env';

export type Partner = {
  name: string;
  /** In `public/images/partners`. The original logo, only made smaller: never redraw or recolour one. */
  logo: string;
  /** As shown, so that wide and tall logos look equally large. */
  width: number;
  height: number;
  /** What the picture says, where that is more than the name. */
  alt?: string;
  /** Only an address that somebody opened and compared with the logo. */
  website?: string;
  /** The year this partnership was announced for. A partner of one year is not shown as a partner of the next. */
  year: number;
  state: 'active' | 'archived';
};

/** The year that the homepage shows. Move it on only once ICF Nigeria has confirmed partners for the new year. */
export const partnerYear = 2026;

/** ICF Nigeria confirmed that every company agrees to its logo here. With null, production would show none. */
export const partnerApproval: Approval = {
  by: 'ICF Nigeria',
  on: '28 December 2026',
  version: '1',
};

const of2026 = (
  name: string,
  logo: string,
  width: number,
  height: number,
  more: Pick<Partner, 'alt' | 'website'> = {},
): Partner => ({ name, logo: `${logo}.webp`, width, height, ...more, year: 2026, state: 'active' });

/** In the order in which they appear. From "Our 2026 Partners" on icfnigeria.org, read on 28 December 2026. */
export const partners: Partner[] = [
  of2026('Assets Microfinance Bank', 'assets-microfinance-bank', 157, 55),
  of2026('Canary Point Holding', 'canary-point-holding', 174, 50),
  of2026('CNM Group', 'cnm-group', 196, 17),
  of2026('Deekay Group of Companies', 'deekay-group', 192, 45, {
    website: 'https://www.deekaygroup.com/',
  }),
  of2026('Empire Leadership', 'empire-leadership', 196, 39, {
    website: 'https://empireleadership.com/',
  }),
  of2026('EZ37 Solutions', 'ez37-solutions', 126, 68),
  of2026('Food Concepts', 'food-concepts', 134, 64, {
    alt: 'Food Concepts: Chicken Republic, PieXpress and The Chopbox',
  }),
  of2026('Heirs Technologies', 'heirs-technologies', 196, 27, {
    website: 'https://heirstechnologies.com/',
  }),
  of2026('Hallmark HMO', 'hallmark-hmo', 180, 48),
  of2026('IHS', 'ihs', 123, 70),
  of2026('Infytel and Netcore', 'infytel-netcore', 196, 42),
  of2026('MeritAbode', 'meritabode', 112, 77, { website: 'https://meritabode.com/' }),
  of2026('Precise Financial Systems', 'precise-financial-systems', 81, 84),
  of2026('Beta Glass', 'beta-glass', 196, 42, { website: 'https://www.betaglass.com/' }),
  of2026('Body Secrets', 'body-secrets', 84, 84),
  of2026('TeKnowledge', 'teknowledge', 196, 36, { website: 'https://teknowledge.com/' }),
  of2026('Huawei', 'huawei', 196, 43, { website: 'https://www.huawei.com/en/' }),
];

export const shownPartners = (
  env: Pick<Env, 'APP_ENV'>,
  all = partners,
  approval: Approval = partnerApproval,
) =>
  mayShow(env, approval)
    ? all.filter(({ year, state }) => year === partnerYear && state === 'active')
    : [];
